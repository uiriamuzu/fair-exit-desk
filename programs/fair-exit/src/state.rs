use anchor_lang::prelude::*;
#[account]
#[derive(InitSpace)]
pub struct Lot {
    pub seller: Pubkey,
    pub mint: Pubkey,
    pub quote_mint: Pubkey,
    pub nonce: u64,
    pub amount: u64,
    pub decimals: u8,
    pub escrow: Pubkey,
    pub quote_vault: Pubkey,
    pub reserve_price: u64,
    pub dump_value_hint: u64,
    pub feed_inputs_hash: [u8; 32],
    pub commit_end_ts: i64,
    pub reveal_end_ts: i64,
    pub state: Phase,
    pub pause_count: u16,
    pub paused_at: i64,
    pub bid_count: u8,
    pub clearing_price: u64,
    pub filled_amount: u64,
    pub seller_quote: u64,
    pub forfeit_bps: u16,
    pub bump: u8,
    pub report_hash: [u8; 32],
}
#[derive(AnchorSerialize, AnchorDeserialize, InitSpace, Clone, Copy, PartialEq, Eq)]
pub enum Phase {
    Open,
    Revealing,
    Paused,
    Cleared,
    Settled,
    Cancelled,
}
impl Lot {
    pub fn live(&self) -> bool {
        matches!(self.state, Phase::Open | Phase::Revealing)
    }
    pub fn can_claim(&self) -> bool {
        matches!(
            self.state,
            Phase::Cleared | Phase::Settled | Phase::Cancelled
        )
    }
    pub fn cost(&self, qty: u64, price: u64) -> Result<u64> {
        let unit = 10u128
            .checked_pow(self.decimals as u32)
            .ok_or(crate::Fail::Arithmetic)?;
        let value = (qty as u128 * price as u128).div_ceil(unit);
        u64::try_from(value).map_err(|_| error!(crate::Fail::Arithmetic))
    }
}
#[account]
#[derive(InitSpace, Default)]
pub struct Bid {
    pub lot: Pubkey,
    pub bidder: Pubkey,
    pub commitment: [u8; 32],
    pub deposit: u64,
    pub index: u8,
    pub revealed_price: u64,
    pub revealed_qty: u64,
    pub revealed: bool,
    pub filled_qty: u64,
    pub charged: u64,
    pub settled: bool,
}
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct Terms {
    pub nonce: u64,
    pub amount: u64,
    pub reserve_price: u64,
    pub dump_value_hint: u64,
    pub commit_end_ts: i64,
    pub reveal_end_ts: i64,
    pub forfeit_bps: u16,
}
#[event]
pub struct Settled {
    pub lot: Pubkey,
    pub clearing_price: u64,
    pub filled: u64,
    pub bidders: u8,
    pub report_hash: [u8; 32],
}
#[event]
pub struct GuardUpdated {
    pub lot: Pubkey,
    pub paused: bool,
    pub pause_count: u16,
    pub commit_end_ts: i64,
    pub reveal_end_ts: i64,
}
