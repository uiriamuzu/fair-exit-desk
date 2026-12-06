use crate::{ErrorCode, TokenFeed};
use anchor_lang::prelude::*;
mod wide {
    uint::construct_uint! { pub struct U256(4); }
}
use wide::U256;
pub(crate) const DEMO: Pubkey = pubkey!("5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6");
const RAY: Pubkey = pubkey!("CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK");
const RAY_DEV: Pubkey = pubkey!("DRayAUgENGQBKVaX8owNhgzkEDyoHTGVEGHVJT1E9pfH");
const ORCA: Pubkey = pubkey!("whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc");

fn bytes<const N: usize>(data: &[u8], i: usize) -> Result<[u8; N]> {
    data.get(i..i + N)
        .and_then(|b| b.try_into().ok())
        .ok_or_else(|| error!(ErrorCode::WrongPool))
}
fn to_u128(value: U256) -> Result<u128> {
    require!(value <= U256::from(u128::MAX), ErrorCode::PriceOverflow);
    Ok(value.low_u128())
}
fn observation(feed: &TokenFeed, a: &AccountInfo, kind: u8) -> Result<(u128, u128)> {
    let d = a.try_borrow_data()?;
    // The demo program accounts for both reserves on each SPL-backed swap.
    // Raydium offsets are PoolInfoLayout.offsetOf() in SDK v2 0.2.87-alpha.
    // Orca offsets follow getWhirlpoolEncoder() in whirlpools-client 7.0.0.
    let (ma, mb, sqrt, liq, disc) = match kind {
        1 if *a.owner == DEMO => (8, 40, 0, 0, "account:DemoPool"),
        2 if *a.owner == RAY || *a.owner == RAY_DEV => (73, 105, 253, 237, "account:PoolState"),
        3 if *a.owner == ORCA => (101, 181, 65, 49, "account:Whirlpool"),
        _ => return err!(ErrorCode::WrongPool),
    };
    require!(
        d.get(..8)
            == Some(&anchor_lang::solana_program::hash::hash(disc.as_bytes()).to_bytes()[..8]),
        ErrorCode::WrongPool
    );
    let mint_a = Pubkey::new_from_array(bytes(&d, ma)?);
    let mint_b = Pubkey::new_from_array(bytes(&d, mb)?);
    let forward = mint_a == feed.mint && mint_b == feed.quote_mint;
    require!(
        forward || (mint_b == feed.mint && mint_a == feed.quote_mint),
        ErrorCode::WrongPool
    );
    let (price, weight) = if kind == 1 {
        let mut base = u64::from_le_bytes(bytes(&d, 72)?) as u128;
        let mut quote = u64::from_le_bytes(bytes(&d, 80)?) as u128;
        if !forward {
            core::mem::swap(&mut base, &mut quote);
        }
        require!(base > 0 && quote > 0, ErrorCode::NoLiquidity);
        ((quote << 64) / base, quote)
    } else {
        let root = U256::from(u128::from_le_bytes(bytes(&d, sqrt)?));
        let l = U256::from(u128::from_le_bytes(bytes(&d, liq)?));
        require!(!root.is_zero(), ErrorCode::NoLiquidity);
        let squared = root * root;
        let spot = if forward {
            squared >> 64
        } else {
            (U256::one() << 192) / squared
        };
        let weight = if forward {
            (l * root) >> 64
        } else {
            (l << 64) / root
        };
        (to_u128(spot)?, to_u128(weight)?)
    };
    require!(price > 0 && weight > 0, ErrorCode::NoLiquidity);
    Ok((price, weight))
}
pub fn median(feed: &TokenFeed, accounts: &[AccountInfo]) -> Result<u128> {
    require!(
        accounts.len() == feed.pool_count as usize,
        ErrorCode::WrongPool
    );
    let mut readings = Vec::with_capacity(accounts.len());
    let mut total = U256::zero();
    for (i, account) in accounts.iter().enumerate() {
        require_keys_eq!(feed.pools[i], account.key(), ErrorCode::WrongPool);
        let reading = observation(feed, account, feed.pool_kinds[i])?;
        total += U256::from(reading.1);
        readings.push(reading);
    }
    readings.sort_unstable_by_key(|r| r.0);
    let mut weight = U256::zero();
    for (price, w) in readings {
        weight += U256::from(w);
        if weight * 2 >= total {
            return Ok(price);
        }
    }
    err!(ErrorCode::NoLiquidity)
}
