use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use depth_feed::{program::DepthFeed, Config, TokenFeed};
/// Largest legacy clear with four pool accounts and the compute-limit instruction.
pub const MAX_BIDS:u8=22;
mod state;
pub use state::*;
mod contexts;
pub use contexts::*;
declare_id!("E9rRvnxncXEwwd1TZFfYyehHrzN4gAxGqkwpBDuheDnu");
#[program]
pub mod fair_exit {
    use super::*;
    pub fn create_lot<'info>(
        ctx: Context<'_, '_, '_, 'info, CreateLot<'info>>,
        terms: Terms,
    ) -> Result<()> {
        let a = ctx.accounts;
        let now = Clock::get()?.unix_timestamp;
        require!(
            terms.commit_end_ts > now
                && terms.reveal_end_ts > terms.commit_end_ts
                && terms.amount > 0
                && terms.reserve_price > 0
                && terms.forfeit_bps <= 10000,
            Fail::Terms
        );
        require!(
            a.quote_mint.decimals == 6
                && a.mint.decimals <= 19
                && a.mint.key() != a.quote_mint.key(),
            Fail::Mint
        );
        require_keys_eq!(a.feed.quote_mint, a.quote_mint.key(), Fail::Mint);
        depth_feed::cpi::check_price(
            feed_ctx(&a.depth_program, &a.config, &a.feed, ctx.remaining_accounts),
            a.mint.key(),
        )?;
        send(
            &a.token_program,
            &a.source,
            &a.escrow,
            &a.seller.to_account_info(),
            terms.amount,
            &[],
        )?;
        a.lot.set_inner(Lot {
            seller: a.seller.key(),
            mint: a.mint.key(),
            quote_mint: a.quote_mint.key(),
            nonce: terms.nonce,
            amount: terms.amount,
            decimals: a.mint.decimals,
            escrow: a.escrow.key(),
            quote_vault: a.quote_vault.key(),
            reserve_price: terms.reserve_price,
            dump_value_hint: terms.dump_value_hint,
            feed_inputs_hash: a.feed.inputs_hash,
            commit_end_ts: terms.commit_end_ts,
            reveal_end_ts: terms.reveal_end_ts,
            state: Phase::Open,
            pause_count: 0,
            paused_at: 0,
            bid_count: 0,
            clearing_price: 0,
            filled_amount: 0,
            seller_quote: 0,
            forfeit_bps: terms.forfeit_bps,
            bump: ctx.bumps.lot,
            report_hash: [0; 32],
        });
        Ok(())
    }
    pub fn commit_bid(ctx: Context<CommitBid>, commitment: [u8; 32], deposit: u64) -> Result<()> {
        let a = ctx.accounts;
        let lot = &mut a.lot;
        require!(
            lot.state == Phase::Open && Clock::get()?.unix_timestamp < lot.commit_end_ts,
            Fail::Phase
        );
        require!(deposit > 0 && lot.bid_count < MAX_BIDS, Fail::BidLimit);
        send(
            &a.token_program,
            &a.source,
            &a.quote_vault,
            &a.bidder.to_account_info(),
            deposit,
            &[],
        )?;
        a.bid.set_inner(Bid {
            lot: lot.key(),
            bidder: a.bidder.key(),
            commitment,
            deposit,
            index: lot.bid_count,
            ..Default::default()
        });
        lot.bid_count += 1;
        Ok(())
    }
    pub fn reveal_bid(ctx: Context<Reveal>, price: u64, qty: u64, salt: [u8; 32]) -> Result<()> {
        let a = ctx.accounts;
        let lot = &mut a.lot;
        let bid = &mut a.bid;
        let now = Clock::get()?.unix_timestamp;
        require!(
            lot.live() && now >= lot.commit_end_ts && now < lot.reveal_end_ts && !bid.revealed,
            Fail::Phase
        );
        let digest = anchor_lang::solana_program::hash::hashv(&[
            &price.to_le_bytes(),
            &qty.to_le_bytes(),
            &salt,
            a.bidder.key().as_ref(),
        ]);
        require!(bid.commitment == digest.to_bytes(), Fail::Commitment);
        require!(
            qty > 0 && price > 0 && lot.cost(qty, price)? <= bid.deposit,
            Fail::Deposit
        );
        bid.revealed = true;
        bid.revealed_price = price;
        bid.revealed_qty = qty;
        lot.state = Phase::Revealing;
        Ok(())
    }
    pub fn guard<'info>(ctx: Context<'_, '_, '_, 'info, WithFeed<'info>>) -> Result<()> {
        let a = ctx.accounts;
        let lot = &mut a.lot;
        require!(lot.live() || lot.state == Phase::Paused, Fail::Phase);
        let ok = depth_feed::cpi::price_status(
            feed_ctx(&a.depth_program, &a.config, &a.feed, ctx.remaining_accounts),
            lot.mint,
        )?
        .get();
        let now = Clock::get()?.unix_timestamp;
        if !ok && lot.state != Phase::Paused {
            lot.state = Phase::Paused;
            lot.paused_at = now;
            lot.pause_count = lot.pause_count.checked_add(1).ok_or(Fail::Arithmetic)?;
            extend(lot, now, 10)?;
        } else if ok && lot.state == Phase::Paused {
            let since = lot.paused_at;
            extend(
                lot,
                since,
                now.saturating_sub(since).saturating_sub(10).max(0),
            )?;
            lot.state = if now < lot.commit_end_ts {
                Phase::Open
            } else {
                Phase::Revealing
            };
            lot.paused_at = 0;
        }
        emit!(GuardUpdated {
            lot: lot.key(),
            paused: lot.state == Phase::Paused,
            pause_count: lot.pause_count,
            commit_end_ts: lot.commit_end_ts,
            reveal_end_ts: lot.reveal_end_ts
        });
        Ok(())
    }
    pub fn clear<'info>(ctx: Context<'_, '_, '_, 'info, WithFeed<'info>>) -> Result<()> {
        let a = ctx.accounts;
        let lot = &mut a.lot;
        require!(
            lot.live() && Clock::get()?.unix_timestamp >= lot.reveal_end_ts,
            Fail::Phase
        );
        let pc = a.feed.pool_count as usize;
        require!(
            ctx.remaining_accounts.len() == pc + lot.bid_count as usize,
            Fail::BidSet
        );
        let (pools, accounts) = ctx.remaining_accounts.split_at(pc);
        depth_feed::cpi::check_price(
            feed_ctx(&a.depth_program, &a.config, &a.feed, pools),
            lot.mint,
        )?;
        let mut bids = Vec::with_capacity(accounts.len());
        let mut mask = 0u32;
        for (i, acc) in accounts.iter().enumerate() {
            require!(acc.is_writable && acc.owner == &crate::ID, Fail::BidSet);
            let b = Bid::try_deserialize(&mut &acc.try_borrow_data()?[..])?;
            let (expected, _) = Pubkey::find_program_address(
                &[b"bid", lot.key().as_ref(), b.bidder.as_ref()],
                &crate::ID,
            );
            require!(
                acc.key() == expected && b.lot == lot.key() && b.index < lot.bid_count,
                Fail::BidSet
            );
            let bit = 1u32 << b.index;
            require!(mask & bit == 0, Fail::BidSet);
            mask |= bit;
            bids.push((i, b));
        }
        bids.sort_unstable_by(|a, b| {
            b.1.revealed_price
                .cmp(&a.1.revealed_price)
                .then_with(|| a.1.index.cmp(&b.1.index))
        });
        let mut remaining = lot.amount;
        for (_, b) in &mut bids {
            if !b.revealed || b.revealed_price < lot.reserve_price || remaining == 0 {
                continue;
            }
            b.filled_qty = b.revealed_qty.min(remaining);
            remaining -= b.filled_qty;
            lot.clearing_price = b.revealed_price;
        }
        lot.filled_amount = lot.amount - remaining;
        for (i, mut b) in bids {
            b.charged = if b.revealed {
                lot.cost(b.filled_qty, lot.clearing_price)?
            } else {
                ((b.deposit as u128 * lot.forfeit_bps as u128) / 10000) as u64
            };
            require!(b.charged <= b.deposit, Fail::Deposit);
            lot.seller_quote = lot
                .seller_quote
                .checked_add(b.charged)
                .ok_or(Fail::Arithmetic)?;
            b.try_serialize(&mut &mut accounts[i].try_borrow_mut_data()?[..])?;
        }
        lot.state = if remaining == lot.amount {
            Phase::Cancelled
        } else {
            Phase::Cleared
        };
        Ok(())
    }
    pub fn settle_bid(ctx: Context<SettleBid>) -> Result<()> {
        let a = ctx.accounts;
        let lot = &a.lot;
        let b = &mut a.bid;
        require!(lot.can_claim() && !b.settled, Fail::Phase);
        let nonce = lot.nonce.to_le_bytes();
        let bump = [lot.bump];
        let seeds: &[&[u8]] = &[b"lot", lot.seller.as_ref(), &nonce, &bump];
        send(
            &a.token_program,
            &a.escrow,
            &a.base_dest,
            &lot.to_account_info(),
            b.filled_qty,
            &[seeds],
        )?;
        send(
            &a.token_program,
            &a.quote_vault,
            &a.quote_dest,
            &lot.to_account_info(),
            b.deposit - b.charged,
            &[seeds],
        )?;
        b.settled = true;
        Ok(())
    }
    pub fn settle_seller(ctx: Context<SettleSeller>, report_hash: [u8; 32]) -> Result<()> {
        let a = ctx.accounts;
        let lot = &mut a.lot;
        require!(
            matches!(lot.state, Phase::Cleared | Phase::Cancelled),
            Fail::Phase
        );
        let nonce = lot.nonce.to_le_bytes();
        let bump = [lot.bump];
        let seeds: &[&[u8]] = &[b"lot", lot.seller.as_ref(), &nonce, &bump];
        send(
            &a.token_program,
            &a.escrow,
            &a.base_dest,
            &lot.to_account_info(),
            lot.amount - lot.filled_amount,
            &[seeds],
        )?;
        send(
            &a.token_program,
            &a.quote_vault,
            &a.quote_dest,
            &lot.to_account_info(),
            lot.seller_quote,
            &[seeds],
        )?;
        lot.state = Phase::Settled;
        lot.report_hash = report_hash;
        emit!(Settled {
            lot: lot.key(),
            clearing_price: lot.clearing_price,
            filled: lot.filled_amount,
            bidders: lot.bid_count,
            report_hash
        });
        Ok(())
    }
    pub fn cancel_lot(ctx: Context<Cancel>) -> Result<()> {
        let l = &mut ctx.accounts.lot;
        require!(
            l.bid_count == 0 && (l.live() || l.state == Phase::Paused),
            Fail::Phase
        );
        l.state = Phase::Cancelled;
        Ok(())
    }
}
fn extend(l: &mut Lot, at: i64, seconds: i64) -> Result<()> {
    for deadline in [&mut l.commit_end_ts, &mut l.reveal_end_ts] {
        if *deadline > at {
            *deadline = deadline.checked_add(seconds).ok_or(Fail::Arithmetic)?;
        }
    }
    Ok(())
}
fn send<'info>(
    program: &Program<'info, Token>,
    from: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    auth: &AccountInfo<'info>,
    amount: u64,
    seeds: &[&[&[u8]]],
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    token::transfer(
        CpiContext::new_with_signer(
            program.to_account_info(),
            Transfer {
                from: from.to_account_info(),
                to: to.to_account_info(),
                authority: auth.clone(),
            },
            seeds,
        ),
        amount,
    )
}
fn feed_ctx<'info>(
    program: &Program<'info, DepthFeed>,
    config: &Account<'info, Config>,
    feed: &Account<'info, TokenFeed>,
    remaining: &[AccountInfo<'info>],
) -> CpiContext<'static, 'static, 'static, 'info, depth_feed::cpi::accounts::CheckPrice<'info>> {
    CpiContext::new(
        program.to_account_info(),
        depth_feed::cpi::accounts::CheckPrice {
            config: config.to_account_info(),
            feed: feed.to_account_info(),
        },
    )
    .with_remaining_accounts(remaining.to_vec())
}
#[error_code]
pub enum Fail {
    #[msg("Invalid lot terms")]
    Terms,
    #[msg("Wrong mint or decimals")]
    Mint,
    #[msg("Instruction outside auction phase")]
    Phase,
    #[msg("Deposit or bid count invalid")]
    BidLimit,
    #[msg("Commitment mismatch")]
    Commitment,
    #[msg("Deposit insufficient")]
    Deposit,
    #[msg("Complete unique bid set required")]
    BidSet,
    #[msg("Amount overflow")]
    Arithmetic,
}
