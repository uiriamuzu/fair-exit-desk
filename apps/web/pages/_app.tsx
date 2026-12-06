import type { AppProps } from "next/app";
import Head from "next/head";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import "../styles.css";
const Connect = dynamic(
  () =>
    import("@solana/wallet-adapter-react-ui").then((m) => m.WalletMultiButton),
  { ssr: false },
);
const wallets: [] = [];
export default function Desk({ Component, pageProps }: AppProps) {
  return (
    <ConnectionProvider
      endpoint={
        process.env.NEXT_PUBLIC_DEVNET_RPC_URL ||
        "https://api.devnet.solana.com"
      }
    >
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          <Head>
            <title>Fair-Exit Desk · Block auctions</title>
            <meta
              name="viewport"
              content="width=device-width,initial-scale=1"
            />
          </Head>
          <header>
            <Link href="/" className="brand">
              <span aria-hidden="true">≋</span> Fair-Exit Desk
            </Link>
            <nav>
              <Link href="/">Auction desk</Link>
              <Link href="/cases">Cases</Link>
            </nav>
            <div className="network">Solana devnet</div>
            <Connect />
          </header>
          <main>
            <Component {...pageProps} />
          </main>
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
