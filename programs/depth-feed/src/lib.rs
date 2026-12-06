use anchor_lang::prelude::*;
declare_id!("5o62YZXBhizBKaHFKzBtbFdVhZRrqpT2wLUWbwfrE4Kf");
mod prices;

#[program]
pub mod depth_feed {
    use super::*;
    pub fn init_config(
        ctx: Context<InitConfig>,
        keeper: Pubkey,
        max_staleness_slots: u64,
    ) -> Result<()> {
        require!(
            keeper != Pubkey::default() && max_staleness_slots > 0,
            ErrorCode::InvalidConfig
        );
        ctx.accounts.config.set_inner(Config {
            admin: ctx.accounts.admin.key(),
            keeper,
            max_staleness_slots,
            rule_version: 1,
        });
        Ok(())
    }
    pub fn upsert_feed(ctx: Context<UpsertFeed>, params: FeedParams) -> Result<()> {
        let n = params.pool_count as usize;
        require!(
            (1..=4).contains(&n)
                && (1..=10000).contains(&params.band_bps)
                && params.ref_spot_q64 > 0
                && params.health <= 3,
            ErrorCode::InvalidConfig
        );
        require!(
            params.mint != params.quote_mint
                && params.depth_tokens.windows(2).all(|w| w[0] <= w[1]),
            ErrorCode::InvalidConfig
        );
        for i in 0..4 {
            if i < n {
                require!(
                    (1..=3).contains(&params.pool_kinds[i])
                        && params.pools[i] != Pubkey::default()
                        && !params.pools[..i].contains(&params.pools[i]),
                    ErrorCode::InvalidConfig
                );
            } else {
                require!(
                    params.pool_kinds[i] == 0 && params.pools[i] == Pubkey::default(),
                    ErrorCode::InvalidConfig
                );
            }
        }
        ctx.accounts.feed.set_inner(TokenFeed {
            mint: params.mint,
            quote_mint: params.quote_mint,
            pools: params.pools,
            pool_kinds: params.pool_kinds,
            pool_count: params.pool_count,
            ref_spot_q64: params.ref_spot_q64,
            band_bps: params.band_bps,
            depth_tokens: params.depth_tokens,
            health: params.health,
            updated_slot: Clock::get()?.slot,
            inputs_hash: params.inputs_hash,
            rule_version: ctx.accounts.config.rule_version,
            bump: ctx.bumps.feed,
        });
        Ok(())
    }
    /// The freshly generated base mint signs for its own devnet fixture. The
    /// demo pool and initial reference are pinned for subsequent refreshes.
    pub fn refresh_demo_feed(ctx: Context<DemoFeed>, quote_mint: Pubkey) -> Result<()> {
        let mint = ctx.accounts.mint.key();
        let pool = &ctx.accounts.pool;
        let feed = &mut ctx.accounts.feed;
        let version = 0x8001;
        let first = feed.mint == Pubkey::default();
        require!(
            first
                || (feed.rule_version == version
                    && feed.pools[0] == pool.key()
                    && feed.quote_mint == quote_mint),
            ErrorCode::InvalidConfig
        );
        let data = pool.try_borrow_data()?;
        let mut bytes = &data[..];
        let discriminator = anchor_lang::solana_program::hash::hash(b"account:DemoPool");
        require!(
            bytes.starts_with(&discriminator.to_bytes()[..8]),
            ErrorCode::WrongPool
        );
        bytes = &bytes[8..];
        require_keys_eq!(Pubkey::deserialize(&mut bytes)?, mint, ErrorCode::WrongPool);
        require_keys_eq!(
            Pubkey::deserialize(&mut bytes)?,
            quote_mint,
            ErrorCode::WrongPool
        );
        let base = u64::deserialize(&mut bytes)? as u128;
        let quote = u64::deserialize(&mut bytes)? as u128;
        require!(base > 0 && quote > 0, ErrorCode::NoLiquidity);
        let spot = (quote << 64) / base;
        let slot = Clock::get()?.slot;
        let hash = anchor_lang::solana_program::hash::hashv(&[
            b"demo-feed-v1",
            pool.key().as_ref(),
            &base.to_le_bytes(),
            &quote.to_le_bytes(),
            &slot.to_le_bytes(),
        ])
        .to_bytes();
        let reference = if first { spot } else { feed.ref_spot_q64 };
        // An out-of-band pool cannot be refreshed into the trusted band.
        require!(
            reference.abs_diff(spot) <= reference / 100 * 3,
            ErrorCode::OutOfBand
        );
        feed.set_inner(TokenFeed {
            mint,
            quote_mint,
            pools: [
                pool.key(),
                Pubkey::default(),
                Pubkey::default(),
                Pubkey::default(),
            ],
            pool_kinds: [1, 0, 0, 0],
            pool_count: 1,
            ref_spot_q64: reference,
            band_bps: 300,
            depth_tokens: [100, 200, 500].map(|bps: u128| (base * bps / (10000 - bps)) as u64),
            updated_slot: slot,
            health: 0,
            inputs_hash: hash,
            rule_version: version,
            bump: ctx.bumps.feed,
        });
        Ok(())
    }
    pub fn check_price(ctx: Context<CheckPrice>, mint: Pubkey) -> Result<()> {
        check_observation(&ctx, mint)
    }

    /// A caller that needs to persist a pause can receive a risk verdict by CPI.
    /// Invalid account substitutions remain instruction errors.
    pub fn price_status(ctx: Context<CheckPrice>, mint: Pubkey) -> Result<bool> {
        match check_observation(&ctx, mint) {
            Ok(()) => Ok(true),
            Err(anchor_lang::error::Error::AnchorError(e))
                if [
                    u32::from(ErrorCode::Stale),
                    u32::from(ErrorCode::BadHealth),
                    u32::from(ErrorCode::OutOfBand),
                    u32::from(ErrorCode::NoLiquidity),
                ]
                .contains(&e.error_code_number) =>
            {
                Ok(false)
            }
            Err(e) => Err(e),
        }
    }
}

fn check_observation(ctx: &Context<CheckPrice>, mint: Pubkey) -> Result<()> {
    let feed = &ctx.accounts.feed;
    let reading = prices::median(feed, ctx.remaining_accounts);
    let spot = reading.as_ref().copied().unwrap_or_default();
    let result = reading.and_then(|_| {
        require!(
            Clock::get()?.slot.saturating_sub(feed.updated_slot)
                <= ctx.accounts.config.max_staleness_slots,
            ErrorCode::Stale
        );
        require!(feed.health < 2, ErrorCode::BadHealth);
        let bps = u128::from(feed.band_bps);
        let limit = (feed.ref_spot_q64 / 10000) * bps + (feed.ref_spot_q64 % 10000) * bps / 10000;
        require!(
            feed.ref_spot_q64.abs_diff(spot) <= limit,
            ErrorCode::OutOfBand
        );
        Ok(())
    });
    let reason = match &result {
        Err(anchor_lang::error::Error::AnchorError(e)) => e.error_code_number,
        Err(_) => u32::MAX,
        Ok(()) => 0,
    };
    emit!(PriceChecked {
        mint,
        spot_q64: spot,
        ok: result.is_ok(),
        reason
    });
    result
}

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(constraint=program.programdata_address()?==Some(program_data.key()))]
    pub program: Program<'info, crate::program::DepthFeed>,
    #[account(constraint=program_data.upgrade_authority_address==Some(admin.key()))]
    pub program_data: Account<'info, ProgramData>,
    #[account(init,payer=admin,space=8+Config::INIT_SPACE,seeds=[b"config"],bump)]
    pub config: Account<'info, Config>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(params:FeedParams)]
pub struct UpsertFeed<'info> {
    #[account(mut)]
    pub keeper: Signer<'info>,
    #[account(seeds=[b"config"],bump,has_one=keeper)]
    pub config: Account<'info, Config>,
    #[account(init_if_needed,payer=keeper,space=8+TokenFeed::INIT_SPACE,seeds=[b"feed",params.mint.as_ref()],bump)]
    pub feed: Account<'info, TokenFeed>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(quote_mint: Pubkey)]
pub struct DemoFeed<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub mint: Signer<'info>,
    /// CHECK: Canonical demo-pool PDA. The handler checks its type and both mints.
    #[account(owner=prices::DEMO, seeds=[b"pool",mint.key().as_ref(),quote_mint.as_ref()], bump, seeds::program=prices::DEMO)]
    pub pool: UncheckedAccount<'info>,
    #[account(init_if_needed,payer=payer,space=8+TokenFeed::INIT_SPACE,seeds=[b"feed",mint.key().as_ref()],bump)]
    pub feed: Account<'info, TokenFeed>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
#[instruction(mint:Pubkey)]
pub struct CheckPrice<'info> {
    #[account(seeds=[b"config"],bump)]
    pub config: Account<'info, Config>,
    #[account(seeds=[b"feed",mint.as_ref()],bump=feed.bump,constraint=feed.mint==mint)]
    pub feed: Account<'info, TokenFeed>,
}
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub keeper: Pubkey,
    pub max_staleness_slots: u64,
    pub rule_version: u16,
}
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct FeedParams {
    pub mint: Pubkey,
    pub quote_mint: Pubkey,
    pub pools: [Pubkey; 4],
    pub pool_kinds: [u8; 4],
    pub pool_count: u8,
    pub ref_spot_q64: u128,
    pub band_bps: u16,
    pub depth_tokens: [u64; 3],
    pub health: u8,
    pub inputs_hash: [u8; 32],
}
#[account]
#[derive(InitSpace)]
pub struct TokenFeed {
    pub mint: Pubkey,
    pub quote_mint: Pubkey,
    pub pools: [Pubkey; 4],
    pub pool_kinds: [u8; 4],
    pub pool_count: u8,
    pub ref_spot_q64: u128,
    pub band_bps: u16,
    pub depth_tokens: [u64; 3],
    pub health: u8,
    pub updated_slot: u64,
    pub inputs_hash: [u8; 32],
    pub rule_version: u16,
    pub bump: u8,
}
#[event]
pub struct PriceChecked {
    pub mint: Pubkey,
    pub spot_q64: u128,
    pub ok: bool,
    pub reason: u32,
}
#[error_code]
pub enum ErrorCode {
    #[msg("Invalid feed configuration")]
    InvalidConfig,
    #[msg("Feed is stale")]
    Stale,
    #[msg("Feed health blocks settlement")]
    BadHealth,
    #[msg("Live spot outside configured band")]
    OutOfBand,
    #[msg("Pool account, mint or owner mismatch")]
    WrongPool,
    #[msg("Pool has no usable liquidity")]
    NoLiquidity,
    #[msg("Price cannot be represented")]
    PriceOverflow,
}
