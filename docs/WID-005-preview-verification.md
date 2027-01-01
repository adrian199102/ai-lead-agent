# WID-005 preview verification | 20 December 2026

## Dashboard accepted • 20 December 2026

[Current preview](https://ai-lead-agent-kt89l9rws-adriangraven02-9841.vercel.app/dashboard) at `61c51b2e13d19feeedfd753dd2c76441ffa49bea`. The user accepted Website Chat controls → Choose your platform → Connect Your AI Sales Agent → Authorized Websites. All four CI workflows passed. The user subsequently reported WID-UAT-023 through WID-UAT-035 all passed (13/13).

- An isolated component harness with simulated React hooks checked eight platform choices, seven help destinations, fallback text, three mocked clipboard writes and the manual copy message. Owner, admin and viewer checks passed for two synthetic workspace inputs, including widget IDs, control visibility and navigation flags. Server-side role conditions were reviewed separately.
- Direct help URL checks reached WordPress, Shopify, Wix, Squarespace, Webflow and WhatsApp help centers. Facebook redirected to sign-in. These are general resources. Actual installation compatibility remains unverified.
- Dashboard acceptance is complete for this build. Keep preview embedding disabled and production on hold. Native messaging remains separate.

## Earlier preview evidence

[Preview dashboard](https://ai-lead-agent-iyec6j0x3-adriangraven02-9841.vercel.app/dashboard) at `3b0ecc384fc9df580abbd5190c6fca29b338f20a`. Deployment `dpl_7fxkkGbQgkrMm5r7RSG9Gz4oSdyF` reached READY with target null. The initial build was skipped by the web path filter. Only the replacement build overrode it.

- GitHub reported success for Node qualification, frontend build, ICE full database integration and ICE reservation concurrency. Both tests in `test/widget-platform-guidance.test.js` passed locally.
- An isolated Node check of transpiled WidgetInstallation with simulated hooks, JSX and clipboard passed all eight selector mappings, seven help host mappings, Direct Chat Link fallback, three copy payloads and unavailable clipboard feedback. No live link or browser clipboard acceptance yet.
- Source review confirmed owner/admin installation controls and Website Chat immediately after Intelligent Conversation Engine. The hosted browser redirected to login. Authenticated role and workspace checks remain open.
- Branch preview embedding flag false. Hosted bootstrap script and both QA frame URLs returned HTTP 404. The bridge frame returned frame-ancestors 'none'. No activation or database changes.

## Dashboard checks passed by the user

1. As QA owner and admin with a configured widget, verify Website Chat navigation, Chat ID, installation warnings and fallback. Check Floating Chat or Embedded Chat for custom, WordPress/WooCommerce, Shopify, Squarespace and Webflow. Verify Embedded Chat or Direct Chat Link for Wix. Facebook/Instagram and WhatsApp/Messenger should recommend Direct Chat Link only. No native messaging claim.
2. Open each platform help link and confirm the correct provider. Custom has no vendor link. Paste the three copied values into plain text and compare to the displayed link and snippets. Do not install preview code.
3. Switch QA workspaces and check for stale IDs, links or permissions. Check viewer restrictions including hidden Sales and ICE, unchanged navigation and no installation controls. Record results and defects before acceptance.

Production remains on hold. Platform compatibility and functional embedded conversations require separate evidence. All prior release gates remain open.
