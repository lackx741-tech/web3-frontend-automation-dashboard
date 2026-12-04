// WalletConnect-style connect modal, self-contained vanilla JS.
// Injected into mirrors (via clone.ts bootstrap) and embedded in generated
// build scripts (via generator.ts), so every packet — generated or BYO —
// gets the same wallet picker. Guards on NEXUS_WALLETS so it never
// double-initializes when both copies land on one page.
//
// Discovery order, same as real Web3Modal/AppKit:
//   1. EIP-6963 announced providers (real wallet name + real icon)
//   2. window.ethereum fallbacks (flag-sniffed: MetaMask, Coinbase, ...)
//   3. WalletConnect row -> lazy-loads the official universal-provider UMD
//      and renders the pairing URI as a QR code.
//
// Usage from runtime or BYO scripts:
//   var pick = await NEXUS.connectWallet({ chainId: 1, projectId: "..." });
//   // pick = { provider, name, account? } or null when dismissed

const MODAL_JS = `(function (global) {
  if (global.NEXUS_WALLETS) return;

  // Dependency pins resolve at runtime from window.NEXUS_DEPS (injected by the
  // mirror bootstrap from src/lib/runtime-deps.ts) so version bumps propagate
  // to every clone without re-injecting. Baked constants are the fallback for
  // standalone packets where no bootstrap ran.
  var NEXUS_DEPS = global.NEXUS_DEPS || {};
  var DEFAULT_WC_PROJECT_ID = "b56e18d47c72ab683b10814fe9495694";
  var WC_UP_URL = NEXUS_DEPS.walletConnectProviderUrl ||
    "https://cdn.jsdelivr.net/npm/@walletconnect/universal-provider@2.17.0/dist/index.umd.js";
  var QR_URL = NEXUS_DEPS.qrCodeUrl ||
    "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js";

  var WC_LOGO_SVG =
    '<svg viewBox="0 0 56 56" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="56" height="56" rx="15" fill="#3396FF"/>' +
    '<path fill="#fff" d="M15.2 20.5c5.4-5.3 14.2-5.3 19.6 0l.65.64a.89.89 0 0 1 0 1.26l-2.26 2.2a.46.46 0 0 1-.66 0l-.91-.88a13.8 13.8 0 0 0-13.5 0l-.97.95a.46.46 0 0 1-.66 0l-2.26-2.2a.89.89 0 0 1 0-1.26l.7-.71zm24.3 4.49l2.02 1.97c.34.34.34.9 0 1.24l-9.12 8.92a.93.93 0 0 1-1.31 0l-6.46-6.32a.23.23 0 0 0-.33 0l-6.46 6.32a.93.93 0 0 1-1.31 0l-9.12-8.92a.88.88 0 0 1 0-1.24l2.02-1.97a.93.93 0 0 1 1.31 0l6.46 6.32c.09.09.24.09.33 0l6.46-6.32a.93.93 0 0 1 1.31 0l6.46 6.32c.09.09.24.09.33 0l6.46-6.32a.93.93 0 0 1 1.31 0z"/>' +
    "</svg>";

  var GENERIC_WALLET_SVG =
    '<svg viewBox="0 0 56 56" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="56" height="56" rx="15" fill="#3d4152"/>' +
    '<path fill="#e8e9ee" d="M14 20c0-2.2 1.8-4 4-4h20c2.2 0 4 1.8 4 4v16c0 2.2-1.8 4-4 4H18c-2.2 0-4-1.8-4-4V20zm4-.9a.9.9 0 0 0 0 1.8h16a.9.9 0 0 0 0-1.8H18zm14.2 10.4a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z"/>' +
    "</svg>";

  var METAMASK_SVG =
    '<svg viewBox="0 0 56 56" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="56" height="56" rx="15" fill="#fff"/>' +
    '<path fill="#E2761B" d="M45.5 8 30.7 20l2.75-6.5L45.5 8z"/>' +
    '<path fill="#E4761B" d="M10.5 8l14.6 12.1-2.6-6.6L10.5 8zm31 24.4-3.9 6 8.4 2.3 2.4-8.2-6.9-.1zM7.6 32.4l2.4 8.2 8.4-2.3-3.9-6-6.9.1z"/>' +
    '<path fill="#E4761B" d="M17.9 24.3l-2.3 3.5 8.3.4-.3-9-5.7 5.1zm20.2 0-5.7-5.1-.2 9 8.3-.4-2.4-3.5zm-19.7 14-5-2.4 4.3-3.4.7 5.8zm14.1-2.4-5 2.4.7-5.8 4.3 3.4z"/>' +
    '<path fill="#D7C1B3" d="M32.4 35.9l-4.3 3.4.4 3.2-.1 1.4 4-3.4v-4.6zm-8.8 0v4.6l4 3.4-.1-1.4.4-3.2-4.3-3.4z"/>' +
    '<path fill="#233447" d="M27.9 27.2l-4.2-1.2 3-1.3 1.2 2.5zm.2 0 1.2-2.5 3 1.3-4.2 1.2z"/>' +
    '<path fill="#CD6116" d="M18.4 35.9l.7-5.8-4.5.1 3.8 5.7zm18.5-5.8.7 5.8 3.8-5.7-4.5-.1zM41 28.2l-8.3-.4.8 4.2 1.2-2.5 3 1.3 3.3-2.6zM18.3 30.8l3-1.3 1.2 2.5.8-4.2-8.3.4 3.3 2.6z"/>' +
    '<path fill="#E4751F" d="M15 28.2l3.5 6.8-.1-3.3-3.4-3.5zm23.2 3.5-.1 3.3 3.5-6.8-3.4 3.5zm-14.9-3.5-.8 4.2.9 5 .3-6.6-.4-2.6zm9.4 0-.4 2.6.2 6.6 1-5-.8-4.2z"/>' +
    '<path fill="#F6851B" d="M33.4 32l-.9 5 .6.5 4.3-3.4.1-2.4-4.1.9zm-14.2-.9.1 2.4 4.3 3.4.7-.5-1-5-4.1-.3z"/>' +
    '<path fill="#C0AD9E" d="M33.2 38.5l.1-1.4-.3-.3h-4l-.3.3v1.4l-4-3.4 1.5 1.2 3 2.1h5.6l3-2.1 1.5-1.2-4.1 3.4z"/>' +
    '<path fill="#161616" d="M32.6 32.5l-.6-.5h-4l-.6.5-.4 3.2.3-.3h4l.3.3-.4-3.2z"/>' +
    '<path fill="#763D16" d="M46.1 21.3l1.2-6-1.8-7.3-14 10.6 5.4 4.6 7.6 2.2 1.7-2-.7-.5 1.1-1.1-.8-.6 1.1-.9-.8-.5zM8.7 15.3l1.2 6-.7.5 1.1.9-.8.6 1.1 1.1-.7.5 1.7 2 7.6-2.2 5.4-4.6-14-10.6-1.9 7.3z"/>' +
    '<path fill="#F6851B" d="M44.5 25.4l-7.6-2.2 2.3 3.5-3.5 6.8 4.6-.1h6.7l-2.5-8zm-32.1-2.2-7.6 2.2-2.5 8h6.7l4.6.1-3.5-6.8 2.3-3.5zm19.9 4l.5-2.1 2.2-5.9h-9l2.2 5.9.5 2.1.2 2.6v6.6h3v-6.6l.2-2.6z"/>' +
    "</svg>";

  var COINBASE_SVG =
    '<svg viewBox="0 0 56 56" xmlns="http://www.w3.org/2000/svg">' +
    '<rect width="56" height="56" rx="15" fill="#0052FF"/>' +
    '<path fill="#fff" fill-rule="evenodd" d="M28 10a18 18 0 1 0 0 36 18 18 0 0 0 0-36zm-5 14h10a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H23a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z"/>' +
    "</svg>";

  function ensureStyles() {
    if (document.getElementById("nxw-style")) return;
    var css =
      ".nxw-overlay{position:fixed;inset:0;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;z-index:2147483000;font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}" +
      ".nxw-card{width:360px;max-width:calc(100vw - 32px);max-height:min(600px,calc(100vh - 48px));background:#141414;border-radius:30px;overflow:hidden;box-shadow:0 12px 60px rgba(0,0,0,.65),0 0 0 1px rgba(255,255,255,.05);display:flex;flex-direction:column;animation:nxw-pop .22s cubic-bezier(.16,1,.3,1)}" +
      "@keyframes nxw-pop{from{opacity:0;transform:scale(.95) translateY(10px)}to{opacity:1;transform:none}}" +
      ".nxw-head{display:flex;align-items:center;justify-content:space-between;padding:20px 20px 6px;flex-shrink:0}" +
      ".nxw-title{font-size:20px;font-weight:600;color:#f1f1f1;letter-spacing:-.02em;margin:0;line-height:1.2}" +
      ".nxw-icbtn{width:32px;height:32px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:#c9c9cf;font-size:15px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .15s}" +
      ".nxw-icbtn:hover{background:rgba(255,255,255,.15)}" +
      ".nxw-icbtn:disabled{opacity:.35;cursor:default}" +
      ".nxw-list{padding:12px;overflow-y:auto;flex:1;scrollbar-width:thin}" +
      ".nxw-row{display:flex;align-items:center;gap:14px;width:100%;padding:10px 12px;border-radius:18px;background:transparent;border:0;cursor:pointer;text-align:left;transition:background .15s;box-sizing:border-box}" +
      ".nxw-row:hover{background:rgba(255,255,255,.05)}" +
      ".nxw-row:active{background:rgba(255,255,255,.08)}" +
      ".nxw-row.wc{background:rgba(51,150,255,.09)}" +
      ".nxw-row.wc:hover{background:rgba(51,150,255,.15)}" +
      ".nxw-wicon{width:40px;height:40px;border-radius:12px;flex-shrink:0;overflow:hidden;display:block}" +
      ".nxw-wicon img{width:100%;height:100%;display:block;object-fit:cover}" +
      ".nxw-wicon svg{width:100%;height:100%;display:block}" +
      ".nxw-wname{font-size:16px;font-weight:500;color:#f1f1f1;letter-spacing:-.01em}" +
      ".nxw-wtag{margin-left:auto;font-size:13px;color:#9a9da3;flex-shrink:0}" +
      ".nxw-row.wc .nxw-wtag{color:#3396FF}" +
      ".nxw-sect{padding:14px 14px 6px;font-size:13px;font-weight:500;color:#7a7d84;text-transform:uppercase;letter-spacing:.06em}" +
      ".nxw-empty{padding:22px 16px;text-align:center;color:#9a9da3;font-size:14px;line-height:1.5}" +
      ".nxw-qrbody{display:flex;flex-direction:column;align-items:center;padding:8px 24px 24px;gap:16px;overflow-y:auto}" +
      ".nxw-qrtext{font-size:15px;color:#d4d4d8;text-align:center;line-height:1.5;margin:0}" +
      ".nxw-qrcard{background:#fff;border-radius:24px;padding:16px;width:272px;height:272px;display:flex;align-items:center;justify-content:center;box-sizing:border-box;flex-shrink:0}" +
      ".nxw-qrcard svg{width:100%;height:100%}" +
      ".nxw-qrcard.loading svg{opacity:.25}" +
      ".nxw-copy{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:12px;border-radius:999px;border:0;background:rgba(51,150,255,.12);color:#3396FF;font-size:15px;font-weight:600;cursor:pointer;transition:background .15s}" +
      ".nxw-copy:hover{background:rgba(51,150,255,.2)}" +
      ".nxw-note{font-size:12px;color:#7a7d84;text-align:center;margin:0}" +
      ".nxw-err{padding:14px 18px;margin:0 12px 12px;border-radius:14px;background:rgba(255,80,80,.1);color:#ff9d9d;font-size:13px;line-height:1.45;display:none}" +
      ".nxw-spin{width:22px;height:22px;border:3px solid rgba(0,0,0,.12);border-top-color:#3396FF;border-radius:50%;animation:nxw-rot .8s linear infinite;position:absolute}" +
      "@keyframes nxw-rot{to{transform:rotate(360deg)}}";
    var s = document.createElement("style");
    s.id = "nxw-style";
    s.textContent = css;
    document.head.appendChild(s);
  }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (typeof c === "string") n.appendChild(document.createTextNode(c));
      else if (c) n.appendChild(c);
    });
    return n;
  }

  function loadScript(src) {
    loadScript.cache = loadScript.cache || {};
    if (!loadScript.cache[src]) {
      loadScript.cache[src] = new Promise(function (res, rej) {
        var s = document.createElement("script");
        s.src = src;
        s.onload = res;
        s.onerror = function () { rej(new Error("Failed to load " + src)); };
        document.head.appendChild(s);
      });
    }
    return loadScript.cache[src];
  }

  function guessInjectedName(p) {
    if (!p) return "Browser Wallet";
    if (p.isMetaMask) return "MetaMask";
    if (p.isRabby) return "Rabby";
    if (p.isCoinbaseWallet || p.isCoinbaseBrowser) return "Coinbase Wallet";
    if (p.isTrust || p.isTrustWallet) return "Trust Wallet";
    if (p.isBraveWallet) return "Brave Wallet";
    if (p.isOkxWallet || p.isOKExWallet) return "OKX Wallet";
    if (p.isPhantom) return "Phantom";
    if (p.isFrame) return "Frame";
    return "Browser Wallet";
  }

  function injectedIcon(name) {
    if (name === "MetaMask") return METAMASK_SVG;
    if (name === "Coinbase Wallet") return COINBASE_SVG;
    return GENERIC_WALLET_SVG;
  }

  function discoverWallets() {
    return new Promise(function (resolve) {
      var found = [];
      var seen = {};
      function onAnnounce(ev) {
        var d = ev && ev.detail;
        if (!d || !d.info || !d.provider) return;
        if (seen[d.info.uuid]) return;
        seen[d.info.uuid] = 1;
        found.push({
          name: d.info.name || "Wallet",
          icon: d.info.icon || "",
          provider: d.provider,
          source: "eip6963"
        });
      }
      global.addEventListener("eip6963:announceProvider", onAnnounce);
      try {
        global.dispatchEvent(new Event("eip6963:requestProvider"));
      } catch (e) {}
      setTimeout(function () {
        global.removeEventListener("eip6963:announceProvider", onAnnounce);
        var eth = global.ethereum;
        var providers = eth && eth.providers && eth.providers.length ? eth.providers : eth ? [eth] : [];
        providers.forEach(function (p) {
          var covered = found.some(function (w) { return w.provider === p; });
          if (covered) return;
          var name = guessInjectedName(p);
          found.push({ name: name, icon: "", fallbackIcon: injectedIcon(name), provider: p, source: "injected" });
        });
        resolve(found);
      }, 380);
    });
  }

  function walletRow(wallet, tagText, extraClass, onClick) {
    var iconWrap = el("span", { class: "nxw-wicon" });
    if (wallet.icon && wallet.icon.indexOf("data:") === 0) {
      iconWrap.appendChild(el("img", { src: wallet.icon, alt: "" }));
    } else if (wallet.icon && /^https?:/.test(wallet.icon)) {
      iconWrap.appendChild(el("img", { src: wallet.icon, alt: "" }));
    } else {
      iconWrap.innerHTML = wallet.fallbackIcon || GENERIC_WALLET_SVG;
    }
    var row = el("button", { class: "nxw-row" + (extraClass || ""), onclick: onClick }, [
      iconWrap,
      el("span", { class: "nxw-wname", text: wallet.name }),
      el("span", { class: "nxw-wtag", text: tagText || "" })
    ]);
    return row;
  }

  function closeOverlay() {
    var ov = document.getElementById("nxw-overlay");
    if (ov) ov.remove();
  }

  // WalletConnect pairing via the official universal-provider UMD.
  function connectWalletConnect(opts, ui) {
    return Promise.all([loadScript(WC_UP_URL), loadScript(QR_URL)]).then(function () {
      var mod = global["@walletconnect/universal-provider"];
      var Ctor = mod && (mod.default || mod.UniversalProvider || mod);
      if (!Ctor || !Ctor.init) throw new Error("WalletConnect provider failed to initialize.");
      return Ctor.init({
        projectId: opts.projectId || global.NEXUS_WC_PROJECT_ID || NEXUS_DEPS.walletConnectProjectId || DEFAULT_WC_PROJECT_ID,
        metadata: {
          name: document.title || "NEXUS packet",
          description: "NEXUS wallet session",
          url: location.origin,
          icons: []
        }
      });
    }).then(function (up) {
      return new Promise(function (resolve, reject) {
        var done = false;
        up.on("display_uri", function (uri) {
          ui.renderQr(uri);
        });
        var chainId = opts.chainId || 1;
        up.connect({
          namespaces: {
            eip155: {
              methods: [
                "eth_sendTransaction",
                "eth_signTransaction",
                "eth_sign",
                "personal_sign",
                "eth_signTypedData",
                "eth_signTypedData_v4"
              ],
              chains: ["eip155:" + chainId],
              events: ["chainChanged", "accountsChanged"],
              rpcMap: {}
            }
          }
        }).then(function () {
          if (done) return;
          done = true;
          resolve(up);
        }).catch(function (err) {
          if (done) return;
          done = true;
          reject(err || new Error("WalletConnect session rejected."));
        });
      });
    });
  }

  function renderQrInto(card, uri) {
    var box = card.querySelector(".nxw-qrcard");
    if (!box) return;
    box.classList.remove("loading");
    var spin = box.querySelector(".nxw-spin");
    if (spin) spin.remove();
    if (global.qrcode) {
      var qr = global.qrcode(0, "M");
      qr.addData(uri);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
    } else {
      box.textContent = uri;
    }
    var copy = card.querySelector(".nxw-copy");
    if (copy) {
      copy.onclick = function () {
        try {
          navigator.clipboard.writeText(uri);
          copy.textContent = "Link copied";
          setTimeout(function () { copy.textContent = "Copy link"; }, 1600);
        } catch (e) {}
      };
      copy.disabled = false;
    }
  }

  function showView(card, listView, qrView, which, title) {
    listView.style.display = which === "list" ? "block" : "none";
    qrView.style.display = which === "qr" ? "flex" : "none";
    title.textContent = which === "qr" ? "WalletConnect" : "Connect Wallet";
    var back = card.querySelector(".nxw-back");
    if (back) back.style.visibility = which === "qr" ? "visible" : "hidden";
  }

  function open(opts) {
    opts = opts || {};
    ensureStyles();
    closeOverlay();

    return new Promise(function (resolve) {
      var settled = false;
      function done(value) {
        if (settled) return;
        settled = true;
        closeOverlay();
        resolve(value);
      }

      var title = el("h2", { class: "nxw-title", text: "Connect Wallet" });
      var backBtn = el("button", { class: "nxw-icbtn nxw-back", html: "&#8592;", title: "Back" });
      backBtn.style.visibility = "hidden";
      var closeBtn = el("button", { class: "nxw-icbtn", html: "&#10005;", title: "Close", onclick: function () { done(null); } });

      var listView = el("div", { class: "nxw-list" });
      var errBox = el("p", { class: "nxw-err" });
      function setErr(msg) {
        if (!msg) { errBox.style.display = "none"; return; }
        errBox.textContent = msg;
        errBox.style.display = "block";
      }

      var qrCard = el("div", { class: "nxw-qrcard loading" }, [el("span", { class: "nxw-spin" })]);
      var copyBtn = el("button", { class: "nxw-copy", text: "Copy link", disabled: "disabled" });
      var qrView = el("div", { class: "nxw-qrbody" }, [
        el("p", { class: "nxw-qrtext", text: "Scan this QR code with your phone" }),
        qrCard,
        copyBtn,
        el("p", { class: "nxw-note", text: "Connect from your mobile wallet" })
      ]);
      qrView.style.display = "none";

      var card = el("div", { class: "nxw-card", role: "dialog", "aria-modal": "true" }, [
        el("div", { class: "nxw-head" }, [backBtn, title, closeBtn]),
        errBox,
        listView,
        qrView
      ]);

      var overlay = el("div", { id: "nxw-overlay", class: "nxw-overlay" }, [card]);
      overlay.addEventListener("click", function (ev) {
        if (ev.target === overlay) done(null);
      });
      document.body.appendChild(overlay);

      backBtn.addEventListener("click", function () {
        setErr(null);
        showView(card, listView, qrView, "list", title);
      });

      listView.appendChild(el("div", { class: "nxw-empty", text: "Detecting wallets…" }));

      discoverWallets().then(function (wallets) {
        listView.innerHTML = "";

        var wcWallet = { name: "WalletConnect", fallbackIcon: WC_LOGO_SVG };
        listView.appendChild(walletRow(wcWallet, "QR code", " wc", function () {
          setErr(null);
          showView(card, listView, qrView, "qr", title);
          qrCard.classList.add("loading");
          if (!qrCard.querySelector(".nxw-spin")) qrCard.appendChild(el("span", { class: "nxw-spin" }));
          connectWalletConnect(opts, {
            renderQr: function (uri) { renderQrInto(card, uri); }
          }).then(function (provider) {
            done({ provider: provider, name: "WalletConnect", via: "walletconnect" });
          }).catch(function (err) {
            setErr((err && err.message) || "WalletConnect failed. Try again.");
            showView(card, listView, qrView, "list", title);
          });
        }));

        if (wallets.length) {
          listView.appendChild(el("div", { class: "nxw-sect", text: "Installed" }));
          wallets.forEach(function (w) {
            listView.appendChild(walletRow(w, "", "", function () {
              w.provider.request({ method: "eth_requestAccounts" })
                .then(function (accounts) {
                  done({
                    provider: w.provider,
                    name: w.name,
                    via: w.source,
                    account: accounts && accounts[0] ? accounts[0] : null
                  });
                })
                .catch(function (err) {
                  setErr(w.name + ": " + ((err && err.message) || "connection rejected"));
                });
            }));
          });
        } else {
          listView.appendChild(el("div", {
            class: "nxw-empty",
            text: "No browser wallet detected. Install MetaMask or another wallet, or connect with WalletConnect."
          }));
        }
      });
    });
  }

  global.NEXUS_WALLETS = { open: open };
  var N = global.NEXUS = global.NEXUS || {};
  if (!N.connectWallet) {
    N.connectWallet = function (o) { return open(o || {}); };
  }
})(typeof window !== "undefined" ? window : globalThis);
`;

export const WALLET_MODAL_JS = MODAL_JS;
