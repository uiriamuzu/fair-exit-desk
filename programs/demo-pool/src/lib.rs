use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
declare_id!("5jEiy6jiQ46J58xA1JM3sE5JrAEKfgpugjMJNTEoHSK6");

#[program]
pub mod demo_pool {
    use super::*;
    pub fn create_pool(ctx: Context<CreatePool>, base: u64, quote: u64) -> Result<()> {
        require!(
            base > 0 && quote > 0 && ctx.accounts.mint.key() != ctx.accounts.quote_mint.key(),
            PoolError::InvalidAmount
        );
        let a = &ctx.accounts;
        for (source, vault, qty) in [
            (&a.base_source, &a.base_vault, base),
            (&a.quote_source, &a.quote_vault, quote),
        ] {
            token::transfer(
                CpiContext::new(
                    a.token_program.to_account_info(),
                    Transfer {
                        from: source.to_account_info(),
                        to: vault.to_account_info(),
                        authority: a.payer.to_account_info(),
                    },
                ),
                qty,
            )?;
        }
        ctx.accounts.pool.set_inner(DemoPool {
            mint: a.mint.key(),
            quote_mint: a.quote_mint.key(),
            base,
            quote,
            bump: ctx.bumps.pool,
        });
        Ok(())
    }
    pub fn swap(ctx: Context<Swap>, base_in: bool, amount: u64, min_out: u64) -> Result<()> {
        let a = ctx.accounts;
        let p = &mut a.pool;
        let (x, y, src, dst, input, output) = if base_in {
            (
                p.base,
                p.quote,
                &a.user_base,
                &a.user_quote,
                &a.base_vault,
                &a.quote_vault,
            )
        } else {
            (
                p.quote,
                p.base,
                &a.user_quote,
                &a.user_base,
                &a.quote_vault,
                &a.base_vault,
            )
        };
        let next = x.checked_add(amount).ok_or(PoolError::InvalidAmount)?;
        let out = (amount as u128 * y as u128 / next as u128) as u64;
        require!(out >= min_out && out > 0, PoolError::InvalidAmount);
        token::transfer(
            CpiContext::new(
                a.token_program.to_account_info(),
                Transfer {
                    from: src.to_account_info(),
                    to: input.to_account_info(),
                    authority: a.user.to_account_info(),
                },
            ),
            amount,
        )?;
        let bump = [p.bump];
        let seeds: &[&[u8]] = &[b"pool", p.mint.as_ref(), p.quote_mint.as_ref(), &bump];
        token::transfer(
            CpiContext::new_with_signer(
                a.token_program.to_account_info(),
                Transfer {
                    from: output.to_account_info(),
                    to: dst.to_account_info(),
                    authority: p.to_account_info(),
                },
                &[seeds],
            ),
            out,
        )?;
        if base_in {
            p.base = next;
            p.quote = y - out;
        } else {
            p.quote = next;
            p.base = y - out;
        }
        Ok(())
    }
    pub fn call_guard<'info>(
        ctx: Context<'_, '_, '_, 'info, CallGuard<'info>>,
        mint: Pubkey,
    ) -> Result<()> {
        let a = &ctx.accounts;
        depth_feed::cpi::check_price(
            CpiContext::new(
                a.depth_program.to_account_info(),
                depth_feed::cpi::accounts::CheckPrice {
                    config: a.config.to_account_info(),
                    feed: a.feed.to_account_info(),
                },
            )
            .with_remaining_accounts(ctx.remaining_accounts.to_vec()),
            mint,
        )
    }
}
#[account]
#[derive(InitSpace)]
pub struct DemoPool {
    pub mint: Pubkey,
    pub quote_mint: Pubkey,
    pub base: u64,
    pub quote: u64,
    pub bump: u8,
}
#[derive(Accounts)]
pub struct CreatePool<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    pub mint: Account<'info, Mint>,
    pub quote_mint: Account<'info, Mint>,
    #[account(init,payer=payer,space=8+DemoPool::INIT_SPACE,seeds=[b"pool",mint.key().as_ref(),quote_mint.key().as_ref()],bump)]
    pub pool: Account<'info, DemoPool>,
    #[account(init,payer=payer,seeds=[b"base",pool.key().as_ref()],bump,token::mint=mint,token::authority=pool)]
    pub base_vault: Account<'info, TokenAccount>,
    #[account(init,payer=payer,seeds=[b"quote",pool.key().as_ref()],bump,token::mint=quote_mint,token::authority=pool)]
    pub quote_vault: Account<'info, TokenAccount>,
    #[account(mut,token::mint=mint,token::authority=payer)]
    pub base_source: Account<'info, TokenAccount>,
    #[account(mut,token::mint=quote_mint,token::authority=payer)]
    pub quote_source: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Swap<'info> {
    pub user: Signer<'info>,
    #[account(mut,seeds=[b"pool",pool.mint.as_ref(),pool.quote_mint.as_ref()],bump=pool.bump)]
    pub pool: Account<'info, DemoPool>,
    #[account(mut,seeds=[b"base",pool.key().as_ref()],bump)]
    pub base_vault: Account<'info, TokenAccount>,
    #[account(mut,seeds=[b"quote",pool.key().as_ref()],bump)]
    pub quote_vault: Account<'info, TokenAccount>,
    #[account(mut,constraint=user_base.mint==pool.mint,token::authority=user)]
    pub user_base: Account<'info, TokenAccount>,
    #[account(mut,constraint=user_quote.mint==pool.quote_mint,token::authority=user)]
    pub user_quote: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
#[derive(Accounts)]
pub struct CallGuard<'info> {
    pub depth_program: Program<'info, depth_feed::program::DepthFeed>,
    pub config: Account<'info, depth_feed::Config>,
    pub feed: Account<'info, depth_feed::TokenFeed>,
}
#[error_code]
pub enum PoolError {
    #[msg("Invalid amount or minimum output")]
    InvalidAmount,
}
