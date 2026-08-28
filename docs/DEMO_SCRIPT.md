# ChainTrust Demo Video Script

**Target length:** 1:30–2:00
**Resolution:** 1920×1080 (desktop) + 375px mobile insert
**Recording tool:** OBS or Loom

---

## Storyboard

### Beat 1 — Hook (0:00–0:10)
**Screen:** Landing page hero
**Voice:** *"ChainTrust is an on-chain escrow and reputation protocol built on Stellar. No middleman, no fees, fully trustless."*
**Action:** Mouse hovers over "Browse Bounties" CTA

### Beat 2 — Wallet Connect (0:10–0:25)
**Screen:** Click "Connect Wallet" → Freighter popup → Connected
**Voice:** *"Connect your Freighter wallet in one click. No sign-up, no KYC — just your Stellar address."*
**Action:** Show the wallet button changing from "Connect" to truncated address

### Beat 3 — Create Bounty (0:25–0:45)
**Screen:** Navigate to Create Bounty → Fill form → Submit
**Voice:** *"Creating a bounty takes 30 seconds. Set a title, description, reward in XLM, and a deadline. Sign the transaction — your funds are now locked in the escrow contract."*
**Action:** Fill form → Click "Create Bounty" → Freighter signs → Toast: "Bounty created!"

### Beat 4 — Bounty Board Live (0:45–0:55)
**Screen:** Bounty Board page with new bounty appearing
**Voice:** *"The bounty board updates in real-time via Soroban event streaming — no page refresh needed."*
**Action:** Show the "Live updates" indicator, bounty card appearing

### Beat 5 — Fund & Submit (0:55–1:10)
**Screen:** Bounty detail → Fund → Submit work
**Voice:** *"A freelancer sees the bounty, funds it with XLM, and submits their work. The status transitions on-chain: Created → Funded → Submitted."*
**Action:** Click "Fund Bounty" → sign → status badge updates → Click "Submit Work" → sign

### Beat 6 — Approve & Badge (1:10–1:25)
**Screen:** Bounty detail → Approve → Badge profile
**Voice:** *"When the client approves, funds release to the freelancer instantly — and a soulbound reputation badge is minted via cross-contract call. Let's check the freelancer's profile."*
**Action:** Click "Approve Work" → sign → navigate to /badges/[freelancer] → badge appears

### Beat 7 — Mobile View (1:25–1:35)
**Screen:** Mobile-width (375px) of the bounty board
**Voice:** *"The entire UI is mobile-responsive. Bottom nav, touch-friendly cards, no horizontal scroll."*
**Action:** Show mobile view of bounty board

### Beat 8 — Close (1:35–1:45)
**Screen:** Landing page or README
**Voice:** *"Two Soroban contracts, one Next.js frontend, fully open-source. Try it at chaintrust.vercel.app."*
**Action:** Show URL

---

## Recording Checklist

- [ ] Desktop recording at 1920×1080
- [ ] Mobile insert at 375px width (use Chrome DevTools device toolbar)
- [ ] Freighter wallet pre-funded with testnet XLM
- [ ] Contracts deployed to testnet
- [ ] Clean browser session (no personal bookmarks visible)
- [ ] Narration recorded separately or live
- [ ] Export as MP4 (H.264, ≤100MB for YouTube)
