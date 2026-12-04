// Single source of truth for every external dependency the injected runtime
// loads. Mirrors inject the runtime at serve time, so bumping a version here —
// or overriding via env — updates every clone mirror on its next load. No
// re-patching needed. Version-pinned URLs self-bust browser caches.
//
// Env overrides:
//   NEXUS_ETHERS_URL            ethers UMD bundle
//   NEXUS_WC_PROVIDER_URL       @walletconnect/universal-provider UMD
//   NEXUS_QR_CODE_URL           qrcode-generator bundle
//   NEXUS_WC_PROJECT_ID         WalletConnect Cloud project id
//   NEXUS_APPKIT_URL            @reown/appkit ESM bundle (esm.sh/jsdelivr)
//   NEXUS_APPKIT_ETHERS_URL     @reown/appkit-adapter-ethers ESM bundle
//   NEXUS_REOWN_PROJECT_ID      Reown AppKit project id
//   PAYMASTER_UPSTREAM_URL      upstream ERC-7677 paymaster to proxy (optional)
export const RUNTIME_DEPS = {
  ethersUrl:
    process.env.NEXUS_ETHERS_URL ??
    "https://cdn.jsdelivr.net/npm/ethers@5.7.2/dist/ethers.umd.min.js",
  walletConnectProviderUrl:
    process.env.NEXUS_WC_PROVIDER_URL ??
    "https://cdn.jsdelivr.net/npm/@walletconnect/universal-provider@2.17.0/dist/index.umd.js",
  qrCodeUrl:
    process.env.NEXUS_QR_CODE_URL ??
    "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js",
  walletConnectProjectId:
    process.env.NEXUS_WC_PROJECT_ID ?? "b56e18d47c72ab683b10814fe9495694",
  appkitUrl:
    process.env.NEXUS_APPKIT_URL ??
    "https://esm.sh/@reown/appkit@1.8.24",
  appkitEthersAdapterUrl:
    process.env.NEXUS_APPKIT_ETHERS_URL ??
    "https://esm.sh/@reown/appkit-adapter-ethers@1.8.24",
  appkitNetworksUrl:
    process.env.NEXUS_APPKIT_NETWORKS_URL ??
    "https://esm.sh/@reown/appkit@1.8.24/networks",
  reownProjectId:
    process.env.NEXUS_REOWN_PROJECT_ID ?? "b56e18d47c72ab683b10814fe9495694",
} as const;
