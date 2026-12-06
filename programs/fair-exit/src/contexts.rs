use super::*;
#[derive(Accounts)]
#[instruction(terms:Terms)]
pub struct CreateLot<'info> {
    #[account(mut)]
    pub seller: Signer<'info>,
    pub mint: Account<'info, Mint>,
    pub quote_mint: Account<'info, Mint>,
    #[account(init,payer=seller,space=8+Lot::INIT_SPACE,seeds=[b"lot",seller.key().as_ref(),&terms.nonce.to_le_bytes()],bump)]
    pub lot: Account<'info, Lot>,
    #[account(init,payer=seller,seeds=[b"escrow",lot.key().as_ref()],bump,token::mint=mint,token::authority=lot)]
    pub escrow: Account<'info, TokenAccount>,
    #[account(init,payer=seller,seeds=[b"cash",lot.key().as_ref()],bump,token::mint=quote_mint,token::authority=lot)]
    pub quote_vault: Account<'info, TokenAccount>,
    #[account(mut,token::mint=mint,token::authority=seller)]
    pub source: Account<'info, TokenAccount>,
    pub depth_program: Program<'info, DepthFeed>,
    pub config: Account<'info, Config>,
    pub feed: Account<'info, TokenFeed>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct CommitBid<'info> {
    #[account(mut)]
    pub bidder: Signer<'info>,
    #[account(mut)]
    pub lot: Account<'info, Lot>,
    #[account(init,payer=bidder,space=8+Bid::INIT_SPACE,seeds=[b"bid",lot.key().as_ref(),bidder.key().as_ref()],bump)]
    pub bid: Account<'info, Bid>,
    #[account(mut,address=lot.quote_vault)]
    pub quote_vault: Account<'info, TokenAccount>,
    #[account(mut,constraint=source.mint==lot.quote_mint && source.owner==bidder.key())]
    pub source: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct Reveal<'info> {
    pub bidder: Signer<'info>,
    #[account(mut)]
    pub lot: Account<'info, Lot>,
    #[account(mut,has_one=lot,has_one=bidder)]
    pub bid: Account<'info, Bid>,
}
#[derive(Accounts)]
pub struct WithFeed<'info> {
    #[account(mut,constraint=lot.mint==feed.mint && lot.quote_mint==feed.quote_mint)]
    pub lot: Account<'info, Lot>,
    pub depth_program: Program<'info, DepthFeed>,
    pub config: Account<'info, Config>,
    pub feed: Account<'info, TokenFeed>,
}
#[derive(Accounts)]
pub struct SettleBid<'info> {
    pub lot: Account<'info, Lot>,
    #[account(mut,has_one=lot)]
    pub bid: Account<'info, Bid>,
    #[account(mut,address=lot.escrow)]
    pub escrow: Account<'info, TokenAccount>,
    #[account(mut,address=lot.quote_vault)]
    pub quote_vault: Account<'info, TokenAccount>,
    #[account(mut,constraint=base_dest.mint==lot.mint && base_dest.owner==bid.bidder)]
    pub base_dest: Account<'info, TokenAccount>,
    #[account(mut,constraint=quote_dest.mint==lot.quote_mint && quote_dest.owner==bid.bidder)]
    pub quote_dest: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
#[derive(Accounts)]
pub struct SettleSeller<'info> {
    pub seller: Signer<'info>,
    #[account(mut,has_one=seller)]
    pub lot: Account<'info, Lot>,
    #[account(mut,address=lot.escrow)]
    pub escrow: Account<'info, TokenAccount>,
    #[account(mut,address=lot.quote_vault)]
    pub quote_vault: Account<'info, TokenAccount>,
    #[account(mut,constraint=base_dest.mint==lot.mint && base_dest.owner==seller.key())]
    pub base_dest: Account<'info, TokenAccount>,
    #[account(mut,constraint=quote_dest.mint==lot.quote_mint && quote_dest.owner==seller.key())]
    pub quote_dest: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
#[derive(Accounts)]
pub struct Cancel<'info> {
    pub seller: Signer<'info>,
    #[account(mut,has_one=seller)]
    pub lot: Account<'info, Lot>,
}
