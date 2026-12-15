/* eslint-disable */
/**
 * Landing.jsx — PashuSahay single-page app shell
 * -----------------------------------------------------------------------------
 * Poora desktop + mobile UI ei file e embed kora — kono alada HTML page nei.
 * Login layer-e real login docs (Desktop-loging.html / Mobile-loging.html
 * `?raw` import kore — .html file guloi single source of truth).
 * Eta ek SPA: screen chhoti hote hi Mobile view, badi hote hi Desktop view —
 * turant switch hoy, bina page reload ar bina kono loading screen.
 * Landing page-er Login button (Report CTA-r pashe) click korle login layer
 * khule — alada page/route na, same page-e (viewport onujayi desktop/mobile).
 *
 * Har view nijer isolated document e chole (prottek page er Tailwind config alada),
 * tai shob 100% thik dekhay ar switch instant/smooth thake.
 *
 * Self-contained — the entire desktop + mobile UI is embedded below.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { routeForUser } from "../lib/roleRouting";
import { requestEmailOtp, resendEmailOtp, registerUserWithOtp } from "../lib/email";
import { setSession } from "../lib/session.js";
import { AI_CHAT_UI, AI_CHAT_UI_FALLBACK } from "../locales/aiChatUi";
import LOGIN_SIDE_IMG from "../images/landing/landing_loging.jpg";
import VET_SIDE_IMG from "../images/landing/landing_loging2.jpg";
const SIDE_IMGS = [LOGIN_SIDE_IMG, VET_SIDE_IMG];
// Single source of truth for the backend origin. Used by both the React login
// modal and the iframe postMessage bridge so they cannot drift apart.
const PSL_API_BASE = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_BASE) || "";
const BRIDGE_ROLE_TO_BACKEND = {
  Citizen: "Citizen",
  "Rescue Org": "Rescue Org",
  Rescue: "Rescue Org",
  "BVSc Vet": "BVSc Vet",
  "Vet Officer": "BVSc Vet",
  Gov: "Authority",
  "Govt Auth": "Authority",
  Authority: "Authority",
};
function roleToBackendForBridge(role) {
  return BRIDGE_ROLE_TO_BACKEND[role] || role || "Citizen";
}
const DESKTOP_LOGIN_HTML = "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>PashuSahay – Secure Access Portal</title>\n<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n<link href=\"https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap\" rel=\"stylesheet\">\n<style>\n:root{\n  --ink:#0e2a22; --deep:#0b2e25; --green:#0f5a45; --mint:#d9efe4; --lime:#8fe3a5;\n  --paper:#faf8f4; --field:#fff; --line:#d9d6cd; --muted:#5b6660; --rust:#b8481f; --amber:#f0a35e;\n}\n*{box-sizing:border-box;margin:0;padding:0}\nhtml,body{height:100%}\nbody{font-family:Inter,system-ui,sans-serif;color:var(--ink);background:var(--paper);display:flex;flex-direction:column;min-height:100vh}\na{color:inherit;text-decoration:none}\nbutton{font:inherit;cursor:pointer}\n:focus-visible{outline:2px solid var(--amber);outline-offset:2px}\n\n/* top bars */\n.gov{background:#0a211b;color:#e8efe9;font-size:13px;padding:10px 30px;display:flex;justify-content:space-between;align-items:center}\n.gov span{opacity:.6;margin:0 10px}\n.nav{background:var(--deep);color:#dbe7df;font-size:13px;padding:10px 30px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;border-top:1px solid #163a30}\n.nav .brand{font-family:Outfit;font-weight:600;font-size:17px;color:#fff}\n.nav .pill{background:rgba(143,227,165,.12);color:var(--lime);padding:5px 12px;border-radius:99px;font-size:12px;letter-spacing:.04em;margin-right:auto}\n.nav .tools{display:flex;gap:22px;font-size:12.5px}\n\n/* split */\nmain{flex:1;display:grid;grid-template-columns:60% 40%}\n.hero{position:relative;color:#fff;padding:70px 70px 40px;display:flex;flex-direction:column;\n  background:linear-gradient(180deg,rgba(8,36,29,.82),rgba(8,36,29,.94)),\n  radial-gradient(circle at 70% 35%,#3c5a4c 0,#16372d 60%) ;\n  /* Replace with your photo: url('hero.jpg') center/cover */\n}\n.badge{align-self:flex-start;background:rgba(255,255,255,.1);color:var(--lime);padding:9px 18px;border-radius:99px;font-size:13.5px;letter-spacing:.08em;font-weight:500}\n.hero h1.logo{font-family:Outfit;font-size:40px;margin-top:26px;display:flex;align-items:center;gap:12px}\n.ver{font:500 13px \"JetBrains Mono\",monospace;background:#e9e0b6;color:#4a4020;padding:3px 9px;border-radius:5px}\n.hero .sub{margin-top:8px;max-width:640px;color:#cfdcd3;font-size:16px;line-height:1.4}\n.hero .spacer{flex:1}\n.rule{width:60px;height:4px;background:var(--amber);border-radius:2px;margin-bottom:22px}\n.hero h2{font-family:Outfit;font-size:46px;line-height:1.08;letter-spacing:-.02em;max-width:700px}\n.hero p.lead{margin-top:26px;font-size:21px;line-height:1.45;color:#d3e0d7;max-width:700px;font-weight:300}\n.chips{display:flex;gap:12px;flex-wrap:wrap;margin-top:34px}\n.chip{background:rgba(0,0,0,.35);padding:9px 16px;border-radius:99px;font-size:15px;display:flex;align-items:center;gap:9px}\n.chip i{width:8px;height:8px;border-radius:50%;background:var(--amber)}\n.chip:nth-child(2) i{background:var(--lime)}\n.status{margin-top:auto;padding-top:90px;display:flex;gap:46px;align-items:center;font-size:15px;color:#d3e0d7}\n.status .live{display:flex;gap:14px;align-items:center;max-width:520px}\n.dot{width:12px;height:12px;border-radius:50%;background:#4cd26f;box-shadow:0 0 0 4px rgba(76,210,111,.2);flex:none}\n.mono{font:400 12.5px \"JetBrains Mono\",monospace;letter-spacing:.1em;color:#9db0a5}\n\n/* login */\n.panel{background:var(--paper);padding:50px 60px;display:flex;flex-direction:column;justify-content:center}\n.card{max-width:520px;width:100%;margin:0 auto}\n.tag{display:inline-block;background:var(--mint);color:var(--green);padding:8px 16px;border-radius:6px;font-size:13.5px;letter-spacing:.06em;font-weight:500}\nh3{font-family:Outfit;font-size:38px;letter-spacing:-.02em;margin:18px 0 14px}\n.intro{color:#33433b;line-height:1.65;font-size:15px}\n.lbl{display:block;margin:34px 0 10px;font-size:14.5px;letter-spacing:.04em}\n.roles{display:grid;grid-template-columns:repeat(4,1fr);background:#ece9e1;border-radius:10px;padding:5px;gap:4px}\n.roles button{border:0;background:transparent;padding:11px 6px;border-radius:7px;font-size:15px;color:#33433b}\n.roles button[aria-pressed=\"true\"]{background:var(--green);color:#fff;font-weight:500;box-shadow:0 2px 4px rgba(0,0,0,.2)}\n.row{display:flex;justify-content:space-between;align-items:center;margin-top:22px}\n.row label{font-weight:500;font-size:15px}\n.hint{font:400 12px \"JetBrains Mono\",monospace;background:var(--mint);color:var(--green);padding:4px 8px;border-radius:4px}\n.forgot{color:var(--rust);font-size:14px;font-weight:500}\n.input{display:flex;align-items:center;gap:12px;background:var(--field);border-radius:8px;padding:0 18px;height:56px;margin-top:8px;border:1px solid transparent}\n.input:focus-within{border-color:var(--green)}\n.input input{flex:1;border:0;outline:0;background:transparent;font:inherit;font-size:15px;color:var(--ink);height:100%}\n.input input::placeholder{color:#a3a8a3}\n.input svg{width:20px;height:20px;stroke:#6b756f;fill:none;stroke-width:1.6;flex:none}\n.input button{border:0;background:none;display:flex}\n.cta{width:100%;height:55px;margin-top:26px;background:var(--green);color:#fff;border:0;border-radius:8px;font-size:15px;letter-spacing:.06em;font-weight:500}\n.cta:hover{background:#0c4a39}\n.otp{display:block;text-align:center;margin:28px auto 0;color:var(--green);font-weight:500;background:none;border:0;font-size:15px}\n.or{display:flex;align-items:center;gap:18px;margin:26px 0;color:#778;font-size:13px;letter-spacing:.1em}\n.or::before,.or::after{content:\"\";flex:1;height:1px;background:var(--line)}\n.signup{text-align:center;font-size:15px;color:#33433b}\n.signup a{color:var(--green);font-weight:600}\n.note{margin-top:26px;background:#eceae2;border-radius:8px;padding:14px 16px;font-size:12.5px;line-height:1.4;color:var(--muted);display:flex;gap:12px}\n.note b{color:#444}\n.urgent{margin-top:20px;background:#f6e9e2;border-radius:10px;padding:16px;display:flex;align-items:center;gap:14px}\n.urgent .ico{width:40px;height:40px;border-radius:50%;background:#fbd9c7;display:grid;place-items:center;flex:none}\n.urgent .t{flex:1;font-size:14px;color:#5b4a42;line-height:1.4}\n.urgent .t b{display:block;color:var(--rust);font-size:15px;margin-bottom:3px}\n.report{background:var(--rust);color:#fff;padding:12px 15px;border-radius:6px;font-size:14px;font-weight:600;letter-spacing:.04em;white-space:nowrap}\n\nfooter{background:#0a211b;color:#aab9b0;font-size:13.5px;padding:16px 30px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}\nfooter .l{display:flex;gap:28px;flex-wrap:wrap}\nfooter b{color:#f7d9a8;font-weight:500}\n\n@media(max-width:960px){\n  main{grid-template-columns:1fr}\n  .hero{padding:40px 24px}\n  .hero h2{font-size:32px}\n  .status{padding-top:40px;flex-wrap:wrap;gap:20px}\n  .panel{padding:36px 22px}\n  .nav .tools,.gov .r{display:none}\n  .roles{grid-template-columns:repeat(2,1fr)}\n}\n@media(prefers-reduced-motion:no-preference){.cta,.report{transition:background .15s}}\n</style>\n</head>\n<body>\n\n<header>\n  <div class=\"gov\">\n    <div style=\"white-space:nowrap;\">🏛 भारत सरकार <span>|</span> Government of India <span>•</span> <b style=\"background:#3a3a1f;padding:3px 9px;border-radius:4px;font-weight:500;font-size:12px;color:#f0d98a\">National Portal</b></div>\n    <div class=\"r\">हिन्दी <span>|</span> English <span>•</span> Accessibility <span>•</span> Help</div>\n  </div>\n  <div class=\"nav\">\n    <span class=\"brand\">🛡 PashuSahay</span>\n    <span>Animal Welfare • Rescue • Veterinary Support</span>\n    <span class=\"pill\">● NATIONAL CIVIC PORTAL | GOVT COORDINATION PROTOCOL</span>\n    <div class=\"tools\"><span>हिन्दी | English</span><span>Accessibility (A- A A+)</span><span>Helpdesk &amp; Telemetry</span></div>\n  </div>\n</header>\n\n<main>\n  <section class=\"hero\">\n    <div class=\"badge\">A PUBLIC-SERVICE DIGITAL INFRASTRUCTURE</div>\n    <h1 class=\"logo\">PashuSahay <span class=\"ver\">v4.2 PROD</span></h1>\n    <p class=\"sub\">Connecting citizens, BVSc veterinarians, Gaushalas, SPCA inspectors, and municipal squads across India.</p>\n    <div class=\"spacer\"></div>\n    <div class=\"rule\"></div>\n    <h2>Connecting people, rescue teams, and veterinary care across India.</h2>\n    <p class=\"lead\">Unified digital telemetry for rapid street animal triage, verified ambulance dispatch, and state-wide livestock healthcare governance under the Prevention of Cruelty to Animals (PCA) Act.</p>\n    <div class=\"chips\">\n      <span class=\"chip\"><i></i>Emergency Response</span>\n      <span class=\"chip\"><i></i>Animal Rescue &amp; Shelter</span>\n      <span class=\"chip\"><i></i>Veterinary Clinical Records</span>\n    </div>\n    <div class=\"status\">\n      <div class=\"live\"><span class=\"dot\"></span><span>Live 24x7 Rapid Animal Dispatch Network • Synchronized across 28 States &amp; 8 UTs</span></div>\n      <div class=\"mono\">LATENCY:<br>18ms</div>\n      <div class=\"mono\">SYS_AUTH:<br>SECURE</div>\n    </div>\n  </section>\n\n  <section class=\"panel\">\n    <div class=\"card\">\n      <span class=\"tag\">🔒 PASHUSAHAY SECURE ACCESS PORTAL</span>\n      <h3>Welcome back</h3>\n      <p class=\"intro\">Sign in to access state casualty queues, clinical registries, shelter admissions, and field telemetry.</p>\n\n      <span class=\"lbl\" id=\"roleLbl\">SELECT INSTITUTIONAL ROLE</span>\n      <div class=\"roles\" role=\"group\" aria-labelledby=\"roleLbl\">\n        <button type=\"button\" aria-pressed=\"true\">Citizen</button>\n        <button type=\"button\" aria-pressed=\"false\">Rescue Org</button>\n        <button type=\"button\" aria-pressed=\"false\">BVSc Vet</button>\n        <button type=\"button\" aria-pressed=\"false\">Authority</button>\n      </div>\n\n      <form onsubmit=\"event.preventDefault()\">\n        <div class=\"row\" style=\"margin-top:28px\">\n          <label for=\"id\">Mobile Number or Email</label>\n        </div>\n        <div class=\"input\">\n          <svg viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"9\" cy=\"11\" r=\"2\"/><path d=\"M6 16c.5-2 5.5-2 6 0M14 10h4M14 14h4\"/></svg>\n          <input id=\"id\" type=\"text\" placeholder=\"e.g. 98765 43210 or officer@pashu.gov.in\" autocomplete=\"username\" required>\n        </div>\n\n        <div class=\"row\">\n          <label for=\"pw\">Password</label>\n          <a class=\"forgot\" href=\"#\">Forgot password?</a>\n        </div>\n        <div class=\"input\">\n          <svg viewBox=\"0 0 24 24\"><circle cx=\"8\" cy=\"12\" r=\"3.5\"/><path d=\"M11.5 12H21M18 12v3M15 12v2\"/></svg>\n          <input id=\"pw\" type=\"password\" placeholder=\"Enter secure password\" autocomplete=\"current-password\" required>\n          <button type=\"button\" id=\"eye\" aria-label=\"Show password\">\n            <svg viewBox=\"0 0 24 24\"><path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>\n          </button>\n        </div>\n\n        <button class=\"cta\" type=\"submit\">SIGN IN TO TELEMETRY &nbsp;→</button>\n      </form>\n\n      <button class=\"otp\" type=\"button\">📱 Use Secure Instant OTP instead</button>\n      <div class=\"or\">OR</div>\n      <p class=\"signup\">New to PashuSahay platform? <a href=\"#\">Create an account ↗</a></p>\n\n      <div class=\"note\"><span>⚙</span><span><b>Cryptographically Protected:</b> Session secured via SHA-256 state telemetry token. Used strictly for authorized veterinary care, field tracking, and statutory inspections.</span></div>\n\n      <div class=\"urgent\">\n        <div class=\"ico\">📍</div>\n        <div class=\"t\"><b>Need urgent animal assistance?</b>Report an animal in distress without signing in.</div>\n        <a class=\"report\" href=\"#\">REPORT ANIMAL →</a>\n      </div>\n    </div>\n  </section>\n</main>\n\n<footer>\n  <div class=\"l\"><a href=\"#\">Privacy Policy</a><a href=\"#\">Terms of Use</a><a href=\"#\">Disaster Animal Triage Protocols</a><b>📞 Emergency Toll-Free: 1962 / 1800-425-0012</b></div>\n  <div>Govt of India Guidelines Compliant • © PashuSahay National Welfare Interface</div>\n</footer>\n\n<script>\n// role tabs\ndocument.querySelectorAll('.roles button').forEach(b=>b.addEventListener('click',()=>{\n  document.querySelectorAll('.roles button').forEach(x=>x.setAttribute('aria-pressed','false'));\n  b.setAttribute('aria-pressed','true');\n}));\n// show / hide password\ndocument.getElementById('eye').addEventListener('click',()=>{\n  const p=document.getElementById('pw');\n  p.type=p.type==='password'?'text':'password';\n});\n</script>\n</body>\n</html>\n";
const MOBILE_LOGIN_HTML = "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n<title>PashuSahay – Secure Identity Gateway</title>\n<link href=\"https://fonts.googleapis.com/css2?family=EB+Garamond:wght@600;700&family=Hind:wght@400;500;600&family=Hind+Siliguri:wght@400;500&family=Inter:wght@400;500;600;700&display=swap\" rel=\"stylesheet\">\n<style>\n:root{\n  --bg:#fff5f0; --peach:#fde4d5; --brown:#9a4510; --ink:#4a2a12; --text:#5a4a40;\n  --white:#fffdfb; --blue:#cfe3fb; --slate:#4a627c; --acc:#c9a27e;\n}\n*{box-sizing:border-box;margin:0;padding:0}\nbody{font-family:Inter,system-ui,sans-serif;background:var(--bg);color:var(--text);display:flex;justify-content:center}\n.app{width:100%;max-width:487px;min-height:100vh;display:flex;flex-direction:column}\nbutton{font:inherit;cursor:pointer;border:0}\na{color:inherit;text-decoration:none}\n:focus-visible{outline:2px solid var(--brown);outline-offset:2px}\n\nheader{background:var(--white);padding:14px 20px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 1px 3px rgba(120,60,20,.08)}\n.brand{display:flex;align-items:center;gap:12px}\n.mark{width:36px;height:36px;border-radius:6px;background:var(--brown);color:#fff;display:grid;place-items:center;font:600 22px \"Hind\",sans-serif}\n.brand b{display:block;font:700 20px \"EB Garamond\",serif;color:var(--ink);line-height:1}\n.brand small{font-size:10.5px;letter-spacing:.07em;color:var(--text)}\n.lang{display:flex;background:var(--peach);padding:3px;border-radius:10px;border:1px solid #f5d3bd}\n.lang button{background:transparent;padding:7px 11px;border-radius:8px;font-size:15px;color:var(--text)}\n.lang button[aria-pressed=\"true\"]{background:#fff;font-weight:600;color:#222;box-shadow:0 1px 3px rgba(0,0,0,.12)}\n\n.content{padding:32px 24px 40px}\n.gate{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;letter-spacing:.05em;color:var(--ink);margin-bottom:4px}\n.gate svg{width:16px;height:18px}\nh1{font:700 29px \"EB Garamond\",serif;color:var(--ink);margin:16px 0 10px}\n.lead{font-size:15.5px;line-height:1.7;color:var(--text);margin:0 0 4px}\n.sec{display:block;margin:28px 0 10px;font-size:13px;font-weight:600;letter-spacing:.06em;color:var(--text)}\n.roles{display:grid;grid-template-columns:repeat(4,auto);background:var(--peach);border-radius:12px;padding:5px;gap:2px;justify-content:space-between}\n.roles button{background:transparent;padding:12px 10px;border-radius:8px;font-size:15.5px;color:var(--text)}\n.roles button[aria-pressed=\"true\"]{background:var(--brown);color:#fff;font-weight:600;box-shadow:0 2px 4px rgba(90,40,10,.3)}\n\n.row{display:flex;justify-content:space-between;align-items:baseline;margin-top:24px}\n.row label{font-weight:600;font-size:15px;color:var(--ink)}\n.row small{font-size:12px;color:var(--text);letter-spacing:.03em}\n.row a{color:var(--brown);font-weight:600;font-size:15px}\n.field{display:flex;align-items:center;background:var(--white);border-radius:10px;height:56px;padding:0 16px;margin-top:12px;border:1px solid transparent}\n.field:focus-within{border-color:var(--brown)}\n.field input{flex:1;border:0;outline:0;background:transparent;font:inherit;font-size:16.5px;color:var(--ink)}\n.field input::placeholder{color:#7d6f66}\n.field button{background:none;display:flex;color:var(--brown)}\n.field svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.7}\n\n.cta{width:100%;height:56px;margin-top:24px;background:var(--brown);color:#fff;border-radius:10px;font-size:16.5px;font-weight:600;letter-spacing:.03em;box-shadow:0 4px 8px rgba(120,50,10,.25)}\n.cta:hover{background:#823a0c}\n.otp{width:100%;height:52px;margin-top:16px;background:var(--peach);color:var(--ink);border-radius:10px;font-size:15px;font-weight:500;display:flex;align-items:center;justify-content:center;gap:12px}\n.signup{text-align:center;margin-top:22px;font-size:15.5px;line-height:1.5}\n.signup a{color:#3b5878;font-weight:600}\n\n.band{padding:16px 32px;display:flex;gap:16px;align-items:center}\n.enc{background:#ffeadf;font-size:13px;line-height:1.35;color:var(--text)}\n.enc svg{width:18px;height:20px;flex:none;stroke:var(--ink);fill:none;stroke-width:1.6}\n.sos{background:var(--blue);justify-content:space-between;padding:16px 32px;gap:12px}\n.sos svg{width:26px;height:26px;stroke:#5d7189;fill:none;stroke-width:1.5;flex:none}\n.sos .t{flex:1;min-width:0;font-size:12px;font-weight:600;color:var(--ink);letter-spacing:.04em}\n.sos .t b{display:block;font-size:14.5px;letter-spacing:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}\n.sos a{background:var(--slate);color:#fff;padding:13px 16px;border-radius:7px;font-weight:600;font-size:14px;white-space:nowrap}\n\nfooter{padding:24px 24px 32px;text-align:center;font-size:14.5px}\nfooter nav{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 16px}\nfooter nav i{color:var(--acc);font-style:normal}\nfooter p{margin-top:14px;font-size:12.5px;line-height:1.6;color:#7d6f66}\n\n@media(max-width:380px){.content{padding:22px 18px 32px}.roles button{padding:12px 6px;font-size:14px}header{padding:12px 16px}}\n\n/* ---------- Tablet / larger: proper responsive card layout ---------- */\n.pane-form{width:100%}\n.pane-side{display:none}\n@media (min-width:640px){\n  body{align-items:center;justify-content:center;padding:28px 20px;background:linear-gradient(150deg,#fff5f0 0%,#fde4d5 100%)}\n  .app{max-width:600px;width:100%;min-height:auto;margin:auto;border-radius:18px;overflow:hidden;border:1px solid #f3ddc9;box-shadow:0 20px 55px rgba(120,60,20,.16)}\n  .content{padding:34px 40px 40px}\n  header{padding:16px 32px}\n  .band{padding:18px 40px}\n  footer{padding:24px 40px 32px}\n  h1{font-size:32px}\n}\n@media (max-width:479px){\n  body{background:var(--bg)}\n  .app{max-width:100%}\n}\n@media (min-width:900px){\n  body{background:#efe6dc;padding:0;align-items:stretch}\n  .app{max-width:1080px;margin:0 auto;min-height:100vh;display:flex;flex-direction:row;align-items:stretch;border:0;border-radius:0;box-shadow:0 30px 80px rgba(70,35,10,.25)}\n  .pane-form{flex:1 1 56%;min-width:0;display:flex;flex-direction:column;background:var(--bg)}\n  .pane-side{display:block;position:relative;flex:1 1 44%;min-width:0;overflow:hidden;background:#0b352a}\n  .content{flex:1;max-width:560px;padding:44px 56px 40px}\n  header{padding:20px 56px}\n  .band{padding:18px 56px}\n  footer{padding:26px 56px 34px}\n  h1{font-size:34px}\n  .side-img{position:absolute;inset:0;background-size:cover;background-position:center;opacity:0}\n  .side-img.s1{background-image:url(\"/images/landing/landing_loging.jpg\");animation:sideFadeA 12s infinite}\n  .side-img.s2{background-image:url(\"/images/landing/landing_loging2.jpg\");animation:sideFadeB 12s infinite}\n  .side-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,53,42,.82) 0%,rgba(11,53,42,.35) 55%,rgba(8,35,27,.94) 100%)}\n  .side-copy{position:absolute;left:0;right:0;bottom:0;padding:48px 46px;color:#fff}\n  .side-mark{width:52px;height:52px;border-radius:12px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);display:grid;place-items:center;font:600 30px \"Hind\",sans-serif;color:#fff;margin-bottom:16px}\n  .side-brand{font:700 34px \"EB Garamond\",serif;line-height:1;margin-bottom:12px}\n  .side-tag{font-size:16px;line-height:1.6;color:#e7f0ea;max-width:38ch;margin-bottom:20px}\n  .side-list{list-style:none;padding:0;margin:0;display:grid;gap:10px}\n  .side-list li{position:relative;padding-left:24px;font-size:14px;color:#d6e5dc;letter-spacing:.01em}\n  .side-list li::before{content:\"\";position:absolute;left:0;top:7px;width:8px;height:8px;border-radius:50%;background:#7fd0a6;box-shadow:0 0 0 3px rgba(127,208,166,.25)}\n}\n@keyframes sideFadeA{0%,45%{opacity:1}50%,95%{opacity:0}100%{opacity:1}}\n@keyframes sideFadeB{0%,45%{opacity:0}50%,95%{opacity:1}100%{opacity:0}}\n</style>\n</head>\n<body>\n<div class=\"app\">\n  <div class=\"pane-form\">\n  <header>\n    <div style=\"display:flex;align-items:center;gap:10px\">\n      <button data-psl-back type=\"button\" aria-label=\"Back to home\" style=\"width:34px;height:34px;border-radius:50%;border:1px solid #f5d3bd;background:#fde4d5;color:#9a4510;font-size:17px;line-height:1;display:grid;place-items:center;cursor:pointer;flex:none\">←</button>\n      <div class=\"brand\">\n        <div class=\"mark\">प</div>\n        <div><b>PashuSahay</b><small>NATIONAL TELEMETRY</small></div>\n      </div>\n    </div>\n    <div class=\"lang\" role=\"group\" aria-label=\"Language\">\n      <button type=\"button\" aria-pressed=\"true\">EN</button>\n      <button type=\"button\" aria-pressed=\"false\" style=\"font-family:'Hind Siliguri'\">বাংলা</button>\n      <button type=\"button\" aria-pressed=\"false\" style=\"font-family:Hind\">हिंदी</button>\n    </div>\n  </header>\n\n  <main class=\"content\">\n    <div class=\"gate\">\n      <svg viewBox=\"0 0 16 18\"><path d=\"M8 0l7 3v6c0 4.5-3 7.6-7 9-4-1.400-7-4.500-7-9V3z\" fill=\"#1f6f9f\"/><path d=\"M5 9l2 2 4-4\" stroke=\"#fff\" stroke-width=\"1.8\" fill=\"none\"/></svg>\n      SECURE IDENTITY GATEWAY\n    </div>\n    <h1>Welcome back</h1>\n    <p class=\"lead\">Sign in to access rural livestock registries, veterinary telemetry, and urban emergency dispatch services.</p>\n\n    <span class=\"sec\" id=\"rl\">DESIGNATED ROLE</span>\n    <div class=\"roles\" role=\"group\" aria-labelledby=\"rl\">\n      <button type=\"button\" aria-pressed=\"true\">Citizen</button>\n      <button type=\"button\" aria-pressed=\"false\">Rescue</button>\n      <button type=\"button\" aria-pressed=\"false\">Vet Officer</button>\n      <button type=\"button\" aria-pressed=\"false\">Govt Auth</button>\n    </div>\n\n    <form>\n      <div class=\"row\"><label for=\"uid\">Mobile Number / Official ID</label><small>UIDAI / SPCA / DAHD</small></div>\n      <div class=\"field\"><input id=\"uid\" type=\"text\" placeholder=\"e.g. +91 98765 43210 or Reg ID\" autocomplete=\"username\" required></div>\n\n      <div class=\"row\"><label for=\"pw\">Security Password</label><a href=\"#\">Forgot?</a></div>\n      <div class=\"field\">\n        <input id=\"pw\" type=\"password\" placeholder=\"Enter alphanumeric password\" autocomplete=\"current-password\" required>\n        <button type=\"button\" id=\"eye\" aria-label=\"Show password\"><svg viewBox=\"0 0 24 24\"><path d=\"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg></button>\n      </div>\n\n      <button class=\"cta\" type=\"submit\">AUTHENTICATE &amp; ENTER &nbsp;→</button>\n    </form>\n\n    <div id=\"auth-msg\" class=\"auth-msg\" style=\"display:none\"></div>\n\n    <button class=\"otp\" type=\"button\">\n      <svg width=\"18\" height=\"20\" viewBox=\"0 0 18 20\" fill=\"none\" stroke=\"#9a4510\" stroke-width=\"1.6\"><rect x=\"3\" y=\"1\" width=\"12\" height=\"18\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/></svg>\n      Login with OTP on Registered Mobile\n    </button>\n\n    <p class=\"signup\">New responder or livestock caretaker?<br><a href=\"#\">Create an account ↗</a></p>\n  </main>\n\n  <div class=\"band enc\">\n    <svg viewBox=\"0 0 18 20\"><rect x=\"3\" y=\"9\" width=\"12\" height=\"9\" rx=\"2\"/><path d=\"M6 9V6a3 3 0 016 0v3\"/></svg>\n    <span>256-bit Encrypted Telemetry. Direct liaison node for State Animal Husbandry Departments and local Municipal Corporation rescue vans.</span>\n  </div>\n  <div class=\"band sos\">\n    <svg viewBox=\"0 0 26 26\"><path d=\"M13 5v2M5 10l1.500 1M21 10l-1.500 1M3 20h20M6 20a7 7 0 0114 0\"/></svg>\n    <div class=\"t\">NO LOGIN REQUIRED<b>Report Injured / Critical Animal</b></div>\n    <a href=\"#\">REPORT SOS ›</a>\n  </div>\n\n  <footer>\n    <nav><a href=\"#\">Privacy Policy</a><i>•</i><a href=\"#\">Terms of Telemetry</a><i>•</i><a href=\"#\">Triage Protocols</a><i>•</i><a href=\"#\">Helpline 1962</a></nav>\n    <p>© 2025 PashuSahay • Dedicated to National Animal Welfare &amp; Livestock Emergency Infrastructure</p>\n  </footer>\n  </div>\n  <aside class=\"pane-side\">\n    <div class=\"side-img s1\"></div>\n    <div class=\"side-img s2\"></div>\n    <div class=\"side-shade\"></div>\n    <div class=\"side-copy\">\n      <div class=\"side-mark\">प</div>\n      <div class=\"side-brand\">PashuSahay</div>\n      <p class=\"side-tag\">Secure identity gateway for rural livestock registries, veterinary telemetry and urban emergency dispatch.</p>\n      <ul class=\"side-list\">\n        <li>256-bit encrypted telemetry</li>\n        <li>Direct State Animal Husbandry liaison</li>\n        <li>Helpline 1962 — no login needed</li>\n      </ul>\n    </div>\n  </aside>\n</div>\n\n<script>\nwindow.addEventListener(\"message\", function(e) {\n  var d = e && e.data;\n  if (!d || d.type !== \"psl-login-failed\") return;\n  var msgBox = document.getElementById(\"auth-msg\");\n  if (msgBox) {\n    msgBox.textContent = d.message || \"Authentication failed. Please check your role and credentials.\";\n    msgBox.className = \"auth-msg error\";\n    msgBox.style.display = \"block\";\n  }\n  var submitBtn = document.querySelector(\".cta\");\n  if (submitBtn) submitBtn.disabled = false;\n});\ndocument.querySelectorAll('.roles button').forEach(b=>b.addEventListener('click',()=>{\n  document.querySelectorAll('.roles button').forEach(x=>x.setAttribute('aria-pressed','false'));\n  b.setAttribute('aria-pressed','true');\n}));\ndocument.querySelectorAll('.lang button').forEach(b=>b.addEventListener('click',()=>{\n  document.querySelectorAll('.lang button').forEach(x=>x.setAttribute('aria-pressed','false'));\n  b.setAttribute('aria-pressed','true');\n}));\ndocument.getElementById('eye').addEventListener('click',()=>{\n  const p=document.getElementById('pw');p.type=p.type==='password'?'text':'password';\n});\n</script>\n</body>\n</html>\n";

const DESKTOP_HTML = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta content=\"width=device-width, initial-scale=1.0\" name=\"viewport\"><meta content=\"web_standard\" name=\"shell-type\"><title>PashuSahay — Digital Animal Welfare &amp; Emergency Response Platform</title><link href=\"https://fonts.googleapis.com\" rel=\"preconnect\"><link crossorigin=\"\" href=\"https://fonts.gstatic.com\" rel=\"preconnect\"><link href=\"https://fonts.googleapis.com/css2?family=Literata:wght@400;500;700&amp;family=Nunito+Sans:wght@400;500;700&amp;display=swap\" rel=\"stylesheet\"><link href=\"https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200\" rel=\"stylesheet\">\n<link href=\"https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&amp;display=swap\" rel=\"stylesheet\"><style>@layer base{html,body{margin:0;padding:0;}body{overscroll-behavior:none;}main>:first-child{margin-top:0!important;}main>:last-child{margin-bottom:0!important;}}</style><script src=\"https://cdn.tailwindcss.com\"></script><script id=\"tailwind-config\">tailwind.config = {darkMode: \"class\", theme: {extend: {colors: {\"inverse-primary\":\"#9fd0bd\",\"inverse-on-surface\":\"#eef7f2\",\"secondary-fixed-dim\":\"#9fd0bd\",\"primary-container\":\"#9ed3bf\",\"tertiary-fixed-dim\":\"#e6a3a9\",\"on-surface-variant\":\"#3e4f49\",\"on-secondary-fixed\":\"#04201a\",\"on-secondary-fixed-variant\":\"#234f42\",\"outline-variant\":\"#b7ccc3\",\"primary\":\"#0f4a3c\",\"surface-dim\":\"#d7e3dd\",\"surface-tint\":\"#0f4a3c\",\"primary-fixed\":\"#bfe6d4\",\"surface-container-high\":\"#e2ede7\",\"inverse-surface\":\"#26332f\",\"primary-fixed-dim\":\"#9ed3bf\",\"on-tertiary\":\"#ffffff\",\"secondary-container\":\"#c2e6d5\",\"on-primary-fixed\":\"#062017\",\"secondary-fixed\":\"#c2e6d5\",\"outline\":\"#64786f\",\"on-primary-fixed-variant\":\"#1a5c48\",\"on-primary-container\":\"#08291f\",\"on-surface\":\"#16211d\",\"surface-bright\":\"#f4faf6\",\"background\":\"#f4faf6\",\"surface-container-lowest\":\"#ffffff\",\"on-error\":\"#ffffff\",\"on-tertiary-fixed-variant\":\"#7d2936\",\"on-background\":\"#16211d\",\"surface-container-highest\":\"#dcebe3\",\"on-tertiary-fixed\":\"#40000f\",\"surface\":\"#f4faf6\",\"on-error-container\":\"#93000a\",\"on-tertiary-container\":\"#130002\",\"error-container\":\"#ffdad6\",\"on-primary\":\"#ffffff\",\"surface-variant\":\"#dcebe3\",\"error\":\"#ba1a1a\",\"tertiary-container\":\"#ba5864\",\"surface-container\":\"#e6f3ec\",\"surface-container-low\":\"#edf7f1\",\"on-secondary-container\":\"#2f5f52\",\"on-secondary\":\"#ffffff\",\"tertiary\":\"#9b404c\",\"secondary\":\"#2f6b57\",\"tertiary-fixed\":\"#ffdadb\",\"secondary-dim\":\"#215c49\",\"tertiary-dim\":\"#156b52\",\"primary-dim\":\"#0b352a\",\"error-dim\":\"#821a01\"}, borderRadius: {DEFAULT:\"0.375rem\",sm:\"0.25rem\",md:\"0.375rem\",lg:\"0.5rem\",xl:\"0.75rem\",full:\"9999px\"}, spacing: {\"space-md\": \"1rem\", \"space-lg\": \"1.5rem\", \"margin-mobile\": \"1rem\", \"gutter-mobile\": \"1rem\", margin: \"1.5rem\", \"space-xs\": \"0.25rem\", \"space-sm\": \"0.5rem\", gutter: \"1rem\", \"space-xl\": \"2rem\"}, fontFamily: {\"label-md\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"title-lg\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"display-mobile\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"body-md\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"headline-lg\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"title-md\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"headline-sm\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"body-lg\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"headline-lg-mobile\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"label-sm\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"body-sm\":[\"Outfit\",\"system-ui\",\"sans-serif\"],\"headline-md\":[\"Outfit\",\"system-ui\",\"sans-serif\"]}, fontSize: {\"label-md\": [\"13px\", {lineHeight: \"18px\", letterSpacing: \"0.02em\", fontWeight: \"600\"}], display: [\"48px\", {lineHeight: \"56px\", letterSpacing: \"-0.02em\", fontWeight: \"700\"}], \"title-lg\": [\"18px\", {lineHeight: \"26px\", fontWeight: \"600\"}], \"display-mobile\": [\"36px\", {lineHeight: \"44px\", letterSpacing: \"-0.02em\", fontWeight: \"700\"}], \"body-md\": [\"16px\", {lineHeight: \"24px\", fontWeight: \"400\"}], \"headline-lg\": [\"32px\", {lineHeight: \"40px\", fontWeight: \"700\"}], \"title-md\": [\"16px\", {lineHeight: \"24px\", fontWeight: \"600\"}], \"headline-sm\": [\"20px\", {lineHeight: \"28px\", fontWeight: \"600\"}], \"body-lg\": [\"16px\", {lineHeight: \"26px\", fontWeight: \"400\"}], \"headline-lg-mobile\": [\"26px\", {lineHeight: \"32px\", letterSpacing: \"-0.01em\", fontWeight: \"600\"}], \"label-sm\": [\"12px\", {lineHeight: \"16px\", fontWeight: \"500\"}], \"body-sm\": [\"12px\", {lineHeight: \"18px\", fontWeight: \"400\"}], \"headline-md\": [\"24px\", {lineHeight: \"32px\", letterSpacing: \"-0.01em\", fontWeight: \"600\"}]}}}};</script><style id=\"heavy-fullscreen\">\n/* ============================================================\n   PASHUSAHAYA - HEAVY VISUAL LAYER + FULL SCREEN CONTENT\n   ============================================================ */\n:root{\n  --gold:#d9a441;\n  --gold-soft:#ffe6b0;\n  --forest:#0b352a;\n  --forest-deep:#021e1d;\n  --forest-mid:#0f4a3c;\n  --page-pad:clamp(20px, 2.6vw, 48px);\n}\nhtml{scroll-behavior:smooth;}\n\n/* ---------- 1. FULL SCREEN CONTENT (container cap removed) ---------- */\nhtml .max-w-7xl, html .max-w-4xl{max-width:none !important; width:100% !important;}\nhtml .px-4.lg\\:px-margin{padding-left:var(--page-pad) !important; padding-right:var(--page-pad) !important;}\n\n/* ---------- 2. PAGE BACKDROP + HEAVIER DEFAULT TYPE ---------- */\nhtml body.bg-surface{\n  background:\n    radial-gradient(1200px 620px at 12% -8%, rgba(14,111,104,.12), transparent 62%),\n    radial-gradient(1000px 520px at 96% 6%, rgba(217,164,65,.14), transparent 58%),\n    linear-gradient(180deg,#e7f3ee 0%,#e2f0e9 40%,#f2f9f6 100%) !important;\n  font-weight:600;\n}\n\n/* ---------- 3. HEADER / ANNOUNCEMENT STRIP / NAV ---------- */\nhtml header.bg-surface-container-lowest{\n  background:linear-gradient(180deg,#ffffff 0%,#f2f9f6 100%) !important;\n  border-bottom:1px solid #cfe6dc;\n  box-shadow:0 16px 36px -20px rgba(2,55,52,.5);\n}\nhtml header > div.bg-primary{\n  position:relative;\n  background:linear-gradient(90deg,#04201a 0%,#0a2b20 26%,#0f4a3c 50%,#0a2b20 74%,#04201a 100%) !important;\n  border-bottom:none !important;\n  color:#eaf5ef !important;\n  padding-top:9px !important;\n  padding-bottom:9px !important;\n}\nhtml header > div.bg-primary::after{\n  content:\"\";\n  position:absolute;\n  left:0; right:0; bottom:0;\n  height:3px;\n  background:linear-gradient(90deg,#ff9933 0 33.34%, #ffffff 33.34% 66.67%, #138808 66.67% 100%);\n}\nhtml header > div.bg-primary a:hover,\nhtml header > div.bg-primary button:hover{color:#ffca7a !important;}\nhtml header > div.bg-primary .opacity-40{opacity:.55 !important;}\nhtml header .bg-surface-container-lowest.py-3{\n  border-bottom:3px solid var(--forest);\n  box-shadow:0 12px 28px -16px rgba(2,55,52,.55);\n}\nhtml header nav a:hover{background:rgba(14,111,104,.10) !important;}\n\n/* ---------- 4. BUTTONS (chunky, pressed 3D) ---------- */\nhtml a.bg-primary, html button.bg-primary, html .bg-primary.text-on-primary.rounded{\n  background:linear-gradient(135deg,#2fa286 0%,#155e4c 55%,#0b352a 100%) !important;\n  border:1px solid #082a21 !important;\n  border-radius:6px !important;\n  box-shadow:0 5px 0 #082a21, 0 14px 24px -10px rgba(6,70,66,.55) !important;\n  letter-spacing:.05em;\n  transition:transform .15s ease, box-shadow .15s ease, filter .15s ease;\n}\nhtml a.bg-primary:hover, html button.bg-primary:hover, html .bg-primary.text-on-primary.rounded:hover{\n  transform:translateY(-2px);\n  filter:brightness(1.08);\n  box-shadow:0 7px 0 #082a21, 0 20px 30px -10px rgba(6,70,66,.6) !important;\n}\nhtml a.bg-primary:active, html button.bg-primary:active{\n  transform:translateY(3px);\n  box-shadow:0 2px 0 #082a21 !important;\n}\nhtml a.bg-secondary, html button.bg-secondary{\n  background:linear-gradient(135deg,#f6cd70 0%,#e0a93a 55%,#c98d1f 100%) !important;\n  color:#3a2705 !important;\n  border:1px solid #a9760f !important;\n  border-radius:6px !important;\n  box-shadow:0 5px 0 #a9760f, 0 14px 24px -12px rgba(120,80,10,.6) !important;\n}\nhtml a.bg-secondary:hover, html button.bg-secondary:hover{\n  filter:brightness(1.06);\n  transform:translateY(-2px);\n  box-shadow:0 7px 0 #a9760f, 0 18px 26px -12px rgba(120,80,10,.6) !important;\n}\nhtml button.bg-surface-container-lowest.text-primary{\n  background:#ffffff !important;\n  border:2px solid var(--forest-mid) !important;\n  border-radius:6px !important;\n  box-shadow:0 4px 0 var(--forest) !important;\n}\n\n/* ---------- 5. CARDS & PANELS ---------- */\nhtml .bg-surface-container-lowest.rounded:not(.backdrop-blur-sm){\n  background:linear-gradient(160deg,#ffffff 0%,#fbfdf9 55%,#f1f9f4 100%) !important;\n  border:1px solid #cfe6dc !important;\n  border-left:6px solid var(--forest-mid) !important;\n  border-radius:8px !important;\n  box-shadow:0 24px 42px -28px rgba(2,55,52,.6), 0 2px 6px rgba(2,55,52,.08) !important;\n  transition:transform .25s ease, box-shadow .25s ease;\n}\nhtml .bg-surface-container-lowest.rounded:not(.backdrop-blur-sm):hover{\n  transform:translateY(-5px);\n  box-shadow:0 32px 52px -26px rgba(2,55,52,.65) !important;\n}\nhtml .relative.overflow-hidden{\n  border-radius:8px !important;\n  box-shadow:0 34px 64px -34px rgba(2,55,52,.7) !important;\n}\n\n/* ---------- 6. TYPOGRAPHY (heavy) ---------- */\nhtml h1.font-display{\n  background:linear-gradient(115deg,#0b352a 0%,#228a6e 48%,#45bfa0 85%) !important;\n  -webkit-background-clip:text !important;\n  background-clip:text !important;\n  color:transparent !important;\n  -webkit-text-fill-color:transparent !important;\n}\nhtml h2.font-headline-lg{\n  color:#0b352a !important;\n  border-left:9px solid var(--gold);\n  padding-left:18px;\n  letter-spacing:-.01em;\n}\nhtml .tracking-widest.uppercase{letter-spacing:.18em !important;}\n\n/* ---------- 7. SECTION BANDS (uniform heavy spacing + richer surfaces) ---------- */\nhtml section{padding-top:56px !important; padding-bottom:56px !important;}\nhtml section.bg-primary{\n  background:linear-gradient(120deg,#021e1d 0%,#0b352a 32%,#0f4a3c 68%,#0b352a 100%) !important;\n  border-top:5px solid var(--gold);\n  border-bottom:5px solid var(--gold);\n}\nhtml section.bg-surface{background:linear-gradient(180deg,#e7f3ee,#dfeee7) !important;}\nhtml section.bg-surface-container-low{background:linear-gradient(180deg,#e2f0e9,#d9efe6) !important;}\nhtml section.bg-surface-container-lowest{background:linear-gradient(180deg,#ffffff,#f2f9f6) !important;}\n\n/* ---------- 8. CASE LEDGER TABLE ---------- */\nhtml table thead tr{\n  background:linear-gradient(180deg,#0b352a,#155e4c) !important;\n  color:#ffffff !important;\n  box-shadow:inset 0 -3px 0 var(--gold);\n}\nhtml table thead th{\n  padding-top:15px !important;\n  padding-bottom:15px !important;\n  text-transform:uppercase;\n  letter-spacing:.07em;\n  font-size:12px;\n}\nhtml table tbody tr{border-bottom:1px solid #cfe6dc !important;}\nhtml table tbody tr:nth-child(even){background:rgba(14,111,104,.055) !important;}\nhtml table tbody tr:hover{background:rgba(217,164,65,.18) !important;}\n\n/* ---------- 9. FORM CONTROLS ---------- */\nhtml input, html select, html textarea{\n  background:#ffffff !important;\n  border:2px solid #cfe6dc !important;\n  border-radius:6px !important;\n  box-shadow:inset 0 2px 5px rgba(2,55,52,.07) !important;\n  color:#0f2220 !important;\n  font-weight:600;\n}\nhtml input:focus, html select:focus, html textarea:focus{\n  outline:none !important;\n  border-color:var(--forest-mid) !important;\n  box-shadow:0 0 0 4px rgba(14,111,104,.20) !important;\n}\nhtml label{font-weight:700 !important; color:#0b352a !important; letter-spacing:.02em;}\n\n/* ---------- 10. FOOTER ---------- */\nhtml footer.bg-primary{\n  background:linear-gradient(180deg,#0b352a 0%,#06201a 45%,#03120e 100%) !important;\n  border-top:6px solid var(--gold);\n}\nhtml footer .bg-primary-container{\n  background:linear-gradient(135deg,#228a6e,#0b352a) !important;\n  border:1px solid rgba(255,217,138,.45) !important;\n  border-radius:8px !important;\n  box-shadow:0 20px 40px -24px rgba(0,0,0,.75) !important;\n}\nhtml footer h4{color:var(--gold-soft) !important; text-transform:uppercase; letter-spacing:.08em;}\nhtml footer .text-on-primary-fixed-variant{color:#d8ece4 !important;}\nhtml footer .text-on-primary-container{color:#cfe6dc !important;}\nhtml footer .bg-surface-container-lowest{background:#ffffff !important; color:#0b352a !important;}\nhtml footer a:hover{color:#ffffff !important; text-decoration:underline;}\n\n/* ---------- 11. MISC POLISH ---------- */\nhtml .shadow-sm.rounded-lg{border-radius:8px !important;}\nhtml ::selection{background:rgba(14,111,104,.25);}\n\n</style>\n<link href=\"https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800&display=swap\" rel=\"stylesheet\"><style id=\"green-theme\">:root{--gold:#c8961f;--gold-soft:#ffe6b0;--forest:#0b352a;--forest-deep:#052018;--forest-mid:#0f4a3c;}html,body{font-family:'Outfit','Plus Jakarta Sans',system-ui,sans-serif;}html *{font-family:'Outfit',system-ui,sans-serif;}html .material-symbols-outlined{font-family:'Material Symbols Outlined' !important;}html header{position:sticky;top:0;z-index:60;}html{scroll-behavior:auto;}html section{scroll-margin-top:180px;}html section.spa-hide{display:none !important;}html header>div.bg-primary{padding-top:5px !important;padding-bottom:5px !important;}html header>div:nth-child(3){padding-top:4px !important;padding-bottom:4px !important;}html header nav a{padding-top:6px !important;padding-bottom:6px !important;}html header div.bg-tertiary-fixed{padding-top:6px !important;padding-bottom:6px !important;}html header>div.w-full.bg-surface-container-low{padding-top:5px !important;padding-bottom:5px !important;}html #home-hero{padding-top:14px !important;padding-bottom:16px !important;}html #home-hero h1.font-display{font-size:clamp(30px,3.2vw,50px) !important;line-height:1.08 !important;background:linear-gradient(115deg,#06231b 0%,#0f4a3c 48%,#2f9e7e 85%) !important;-webkit-background-clip:text !important;background-clip:text !important;}html #home-hero img{flex:none !important;align-self:center !important;height:auto !important;width:auto !important;max-width:min(100%,560px);max-height:46vh !important;min-height:0 !important;margin-inline:auto;}html #home-hero a.px-6,html #home-hero a.px-5{padding-top:10px !important;padding-bottom:10px !important;}html header>div.bg-primary{padding-top:3px !important;padding-bottom:3px !important;}html header>div.bg-primary div{font-size:11px !important;}html header>div.w-full.bg-surface-container-low{padding-top:3px !important;padding-bottom:3px !important;}html header>div.w-full.bg-surface-container-low div{font-size:11px !important;}html header>div:nth-child(3){padding-top:2px !important;padding-bottom:2px !important;}html header>div:nth-child(3) img{height:3rem !important;}html header>div:nth-child(3) .font-headline-md{font-size:22px !important;line-height:1.15 !important;}html header nav a{padding-top:4px !important;padding-bottom:4px !important;font-size:13px !important;}html header div.bg-tertiary-fixed{padding-top:4px !important;padding-bottom:4px !important;font-size:12px !important;}html header>div:nth-child(3) img{height:2.5rem !important;}html header>div:nth-child(3) .font-headline-md{font-size:19px !important;}html header>div:nth-child(3) .font-title-sm{font-size:11px !important;}html header>div:nth-child(3) .font-body-sm{font-size:12px !important;line-height:1.2 !important;}html header>div:nth-child(3) .font-label-sm{font-size:11px !important;}html header>div:nth-child(3) .font-label-md{font-size:13px !important;}html header>div:nth-child(3) a{padding-top:6px !important;padding-bottom:6px !important;font-size:13px !important;}html header>div:nth-child(3) .w-8.h-8{width:1.75rem !important;height:1.75rem !important;}html header>div:nth-child(3){padding-top:1px !important;padding-bottom:1px !important;}html header>div:nth-child(3) img{height:2.25rem !important;}html header>div:nth-child(3) .font-headline-md{font-size:18px !important;line-height:1.1 !important;}html header>div:nth-child(3) .font-title-sm{font-size:10px !important;line-height:1.2 !important;}html header>div:nth-child(3) .font-body-sm{line-height:1.15 !important;}html #home-hero{min-height:calc(100vh - 150px) !important;display:flex;align-items:center !important;}html #home-hero>div.max-w-7xl{width:100% !important;}html #home-hero img{max-width:min(100%,640px);max-height:58vh !important;}html #home-hero h1.font-display{font-size:clamp(32px,3vw,46px) !important;}html #home-hero img{max-width:min(100%,720px);max-height:68vh !important;}html #home-hero{align-items:flex-start !important;padding-top:30px !important;}html #home-hero h1.font-display{font-size:clamp(34px,3.2vw,52px) !important;}html #home-hero .space-y-2 span{font-size:17px !important;}html #home-hero .space-y-2 p{font-size:16px !important;line-height:1.7 !important;}html #home-hero a.px-6,html #home-hero a.px-5{padding-top:12px !important;padding-bottom:12px !important;}html #home-hero .space-y-2 span{font-size:15px !important;}html #home-hero .space-y-2 p{font-size:15px !important;line-height:1.65 !important;}html #home-hero div.p-3{font-size:13px !important;}html #home-hero h1.font-display{color:#0b352a !important;-webkit-text-fill-color:#0b352a !important;background:none !important;}html a.bg-primary,html button.bg-primary{box-shadow:0 1px 2px rgba(8,42,33,.30) !important;}html a.bg-primary:hover,html button.bg-primary:hover,html .bg-primary.text-on-primary.rounded:hover{transform:none !important;filter:none !important;box-shadow:0 2px 8px rgba(8,42,33,.32) !important;}html a.bg-primary:active,html button.bg-primary:active{transform:none !important;box-shadow:0 1px 2px rgba(8,42,33,.30) !important;}html a.bg-secondary,html button.bg-secondary{box-shadow:0 1px 2px rgba(120,80,10,.32) !important;}html a.bg-secondary:hover,html button.bg-secondary:hover{transform:none !important;filter:none !important;box-shadow:0 2px 8px rgba(120,80,10,.34) !important;}html #gis-network{padding-top:32px !important;}html #gis-network>div>div:first-child{position:sticky;top:145px;z-index:30;border:1px solid #cfe6dc !important;}html #home-hero.spa-hide{display:none !important;}#ai-pill{transition:opacity .22s ease,transform .22s ease;}.ai-plain{text-shadow:0 1px 2px #fff,0 0 6px #fff,0 0 12px #fff;}#ai-pill #ai-text{font-size:14px !important;line-height:1.5 !important;font-weight:700 !important;}#ai-pill{max-width:min(580px,calc(100vw - 2.5rem));}#ai-pill.chat-open #ai-text{display:none;}#ai-pill #ai-text{white-space:nowrap;}.ai-w{display:inline-block;opacity:0;animation:aiWordIn .38s ease forwards;}@keyframes aiWordIn{from{opacity:0;transform:translateX(46px);}to{opacity:1;transform:translateX(0);}}#ai-text{transition:transform .3s ease,opacity .3s ease;}#ai-chat-f,#ai-chat-m{transform-origin:bottom right;transition:opacity .2s ease,transform .2s ease;}#ai-chat-f.ai-hidden,#ai-chat-m.ai-hidden{opacity:0;transform:translateY(10px) scale(.98);pointer-events:none;}.ai-bubble-u{background:#0f4a3c;color:#fff;border-radius:6px 6px 2px 6px;padding:8px 12px;max-width:85%;margin-left:auto;font-size:13.5px;line-height:1.5;}.ai-bubble-b{background:#fff;border:1px solid #cfe6dc;border-radius:6px 6px 6px 2px;padding:8px 12px;max-width:85%;font-size:13.5px;line-height:1.5;color:#16211d;}.ai-sw{border-radius:9999px;padding:2px 10px;font-size:11px;font-weight:700;color:#fff;opacity:.7;}.ai-sw.on{background:#fff;color:#0f4a3c;opacity:1;}</style></head><body class=\"bg-surface font-body-md text-on-surface antialiased\"><header class=\"w-full z-50 bg-surface-container-lowest\"><div class=\"bg-primary text-on-primary py-1 px-4 lg:px-margin\"><div class=\"max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 font-label-sm text-label-sm\"><div class=\"flex items-center gap-space-sm\"><span class=\"font-medium opacity-90 whitespace-nowrap\" style=\"white-space:nowrap;\">भारत सरकार | Government of India</span><span class=\"opacity-40\">•</span><span class=\"font-semibold text-secondary-fixed\">PUBLIC REPOSITORY &amp; DISPATCH NETWORK</span><span class=\"opacity-40\">•</span><span class=\"opacity-80\">DAHD &amp; SPCA Integrated Interface</span></div><div class=\"flex items-center gap-space-md opacity-90\"><a class=\"hover:underline\" href=\"#main-content\">Skip to Main Content</a><span class=\"opacity-40\">|</span><div class=\"flex items-center gap-1\"><button class=\"hover:underline\">हिन्दी</button><span>/</span><button class=\"font-bold underline\">English</button></div><span class=\"opacity-40\">|</span><a class=\"hover:underline\" data-path=\"helpdesk\" href=\"#\">Helpdesk</a><span class=\"opacity-40\">|</span><span class=\"flex items-center gap-1 font-bold text-secondary-fixed\"><span class=\"material-symbols-outlined text-[16px]\">sensors</span>SYSTEM ONLINE: 99.98%</span></div></div></div><!-- Top Sovereign Registry Strip -->\n\n<div class=\"bg-surface-container-lowest py-2 px-4 lg:px-margin shadow-[0_1px_8px_rgba(0,0,0,0.04)]\"><div class=\"max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4\"><div class=\"flex items-center gap-4\"><img alt=\"PashuSahay brand logo\" class=\"h-16 w-auto object-contain\" src=\"images/Icon/Main.png\"><div class=\"flex flex-col\"><div class=\"flex items-baseline gap-2\"><span class=\"font-headline-md text-headline-md font-bold tracking-tight text-primary\">PashuSahay</span><span class=\"font-title-md text-title-md text-on-surface-variant font-medium\">/ पशुसहाय</span></div><span class=\"font-title-sm text-label-md font-semibold text-secondary uppercase tracking-wider\">Digital Animal Welfare &amp; Emergency Response Platform</span><span class=\"font-body-sm text-body-sm text-outline\">A Public-Service Digital Infrastructure for Citizen Reporting &amp; Veterinary Care</span></div></div><div class=\"flex items-center gap-4 self-end md:self-auto\"><div class=\"hidden sm:flex flex-col text-right\"><span class=\"font-label-sm text-label-sm font-bold text-secondary uppercase tracking-wider flex items-center justify-end gap-1\"><span class=\"inline-block w-2 h-2 rounded-full bg-secondary animate-pulse\"></span> 24×7 EMERGENCY ASSISTANCE</span><span class=\"font-label-md text-label-md font-semibold text-primary\">Toll-Free: 1962 / 1800-425-0012</span></div><a class=\"inline-flex items-center gap-2 bg-secondary text-on-secondary px-5 py-2.5 rounded hover:bg-on-secondary-container transition-colors font-title-md text-title-md font-semibold shadow-sm\" data-path=\"report-an-animal\" href=\"#\"><span class=\"material-symbols-outlined text-[20px]\">e911_emergency</span>Report Emergency</a></div></div></div><nav class=\"bg-surface-container-lowest shadow-[0_2px_4px_rgba(0,0,0,0.03)]\" data-active-classes=\"border-b-2 border-primary text-primary font-bold bg-surface-container-low\"><div class=\"max-w-7xl mx-auto px-4 lg:px-margin flex items-center justify-between overflow-x-auto\"><div class=\"flex items-center py-1 w-full justify-between\"><a aria-current=\"page\" class=\"px-3 py-2 transition-colors whitespace-nowrap border-b-2 border-primary text-primary font-bold bg-surface-container-low\" data-path=\"home\" href=\"#\">Home</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"citizen-services\" href=\"#\">Citizen Services</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"animal-rescue\" href=\"#\">Animal Rescue</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"veterinary-services\" href=\"#\">Veterinary Services</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"animal-health\" href=\"#\">Animal Health</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"gis-map-and-shelters\" href=\"#\">GIS Map &amp; Shelters</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"case-records\" href=\"#\">Case Records</a><a class=\"px-3 py-2 text-on-surface-variant hover:text-primary font-title-md text-body-md transition-colors whitespace-nowrap\" data-path=\"notices\" href=\"#\">Notices</a></div></div></nav><div class=\"bg-tertiary-fixed text-on-tertiary-fixed py-2 px-4 lg:px-margin\"><div class=\"max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 font-body-sm text-body-sm\"><div class=\"flex items-center gap-2\"><span class=\"bg-tertiary-container text-tertiary-fixed font-label-sm text-label-sm font-bold uppercase px-2 py-0.5 rounded-sm tracking-wide\">Important Public Notice</span><span class=\"font-medium\">For injured, abandoned, or distressed animals across municipal &amp; rural jurisdictions, submit a location-enabled emergency report.</span></div><a class=\"font-label-md text-label-md font-bold text-tertiary hover:underline whitespace-nowrap\" data-path=\"report-an-animal\" href=\"#\">SUBMIT INCIDENT REPORT →</a></div></div></header><main class=\"w-full bg-surface min-h-[614px]\" id=\"main-content\"><div class=\"flex flex-col w-full\">\n<!-- SECTION 1: HERO / MAIN SERVICE AREA -->\n<section id=\"home-hero\" class=\"w-full py-6 lg:py-8 px-4 lg:px-margin bg-surface-container-lowest\">\n<div class=\"max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch\">\n<!-- Left Column (60%) -->\n<div class=\"lg:col-span-7 flex flex-col justify-center space-y-4\">\n<div class=\"inline-flex items-center gap-2 self-start bg-surface-container px-3 py-1 rounded\">\n<span class=\"material-symbols-outlined text-primary text-[18px]\">verified</span>\n<span class=\"font-label-sm text-label-sm font-bold tracking-widest text-primary uppercase\">PUBLIC SERVICE DIGITAL INFRASTRUCTURE</span>\n</div>\n<h1 class=\"font-display text-display text-primary tracking-tight leading-tight lg:leading-[1.05]\">\n          Connecting animals in distress with verified rescue squads, veterinary doctors, and district authorities.\n        </h1>\n<div class=\"space-y-2\">\n<span class=\"font-label-sm text-label-sm font-bold tracking-widest text-primary uppercase\">PashuSahay &bull; पशुसहाय</span>\n<p class=\"font-body-md text-body-md text-on-surface-variant leading-relaxed\">\nPashuSahay is India's unified public-service digital infrastructure for animal welfare &amp; emergency response &mdash; connecting citizens, animal welfare organizations, licensed veterinarians and district animal husbandry departments to report, triage and track every case in real time.\n</p>\n</div>\n<div class=\"pt-2 flex flex-wrap items-center gap-3\">\n<a class=\"inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3.5 rounded font-label-md text-label-md font-bold tracking-wide hover:bg-primary-container transition-colors shadow-sm\" data-path=\"report-an-animal\" href=\"#\">\n<span class=\"material-symbols-outlined text-[20px]\">emergency</span>\n            REPORT AN ANIMAL IN NEED\n          </a>\n<a class=\"inline-flex items-center gap-2 bg-surface-container-low text-primary px-5 py-3.5 rounded font-label-md text-label-md font-bold hover:bg-surface-container transition-colors\" data-path=\"gis-map-and-shelters\" href=\"#gis-network\">\n            FIND VETERINARY &amp; DISPENSARY SUPPORT →\n          </a>\n</div>\n<div class=\"p-3 bg-surface-container-low rounded flex items-start gap-3 text-body-sm text-body-sm text-on-surface\">\n<span class=\"material-symbols-outlined text-primary text-[20px] shrink-0 mt-0.5\">policy</span>\n<span>Accessible to all citizens, registered shelters, gaushalas, and accredited veterinary officers across municipal and panchayat jurisdictions under the Prevention of Cruelty to Animals Act, 1960.</span>\n</div>\n</div>\n<!-- Right Column (40%) -->\n<div class=\"lg:col-span-5 flex items-center justify-center h-full\">\n<img alt=\"PashuSahay brand logo\" class=\"h-auto w-full object-contain\" src=\"images/Icon/Main.png\">\n</div>\n</div>\n</section>\n<!-- SECTION 3: LIVE OPERATIONAL RESPONSE INFORMATION (Restrained Metrics Banner) -->\n<section id=\"telemetry\" style=\"background: linear-gradient(135deg, #051a14 0%, #0a2920 45%, #051611 100%); border-top: 1px solid rgba(143,227,165,0.18); border-bottom: 1px solid rgba(143,227,165,0.18); color: #ffffff;\" class=\"w-full py-10 px-4 lg:px-margin shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-7\">\n<div class=\"flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/10\">\n<div>\n<div class=\"flex items-center gap-2 mb-1.5\">\n<span style=\"background: rgba(143,227,165,0.12); color: #8fe3a5; border: 1px solid rgba(143,227,165,0.28);\" class=\"text-[11px] font-bold tracking-widest uppercase px-2.5 py-0.5 rounded-full font-mono\">Real-Time National Telemetry</span>\n<span style=\"background: rgba(245,158,11,0.15); color: #fbbf24; border: 1px solid rgba(245,158,11,0.3);\" class=\"text-[10.5px] font-bold px-2 py-0.5 rounded-full\">ISO 27001 Certified Grid</span>\n</div>\n<h2 style=\"letter-spacing: -0.02em; text-shadow: 0 2px 10px rgba(0,0,0,0.35);\" class=\"text-2xl sm:text-3xl font-bold text-white flex items-center gap-2\">\n<span>Field Response &amp; Incident Telemetry</span>\n</h2>\n</div>\n<div style=\"background: rgba(0,0,0,0.35); border: 1px solid rgba(143,227,165,0.25);\" class=\"flex items-center gap-2.5 px-3.5 py-2 rounded-xl backdrop-blur-md\">\n<span class=\"relative flex h-2.5 w-2.5\">\n<span class=\"animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75\"></span>\n<span class=\"relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500\"></span>\n</span>\n<span style=\"font-family: ui-monospace, monospace; letter-spacing: 0.04em;\" class=\"text-[11.5px] font-bold text-emerald-300\">STATE TELEMETRY HUBS CONNECTED • LIVE</span>\n</div>\n</div>\n<div class=\"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4\">\n<!-- Metric 1: Active Incidents -->\n<div style=\"background: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%); border: 1px solid rgba(245,158,11,0.3); box-shadow: 0 8px 24px rgba(0,0,0,0.35); border-radius: 12px;\" class=\"p-5 flex flex-col justify-between transition-all hover:border-amber-400/50\">\n<div>\n<div class=\"flex items-center justify-between\">\n<span class=\"text-[13px] font-semibold text-emerald-100/90 tracking-wide\">Active Rescue Incidents</span>\n<span style=\"background: rgba(245,158,11,0.18); color: #fbbf24; border: 1px solid rgba(245,158,11,0.4);\" class=\"text-[11px] font-bold px-2 py-0.5 rounded-full\">Live Cases</span>\n</div>\n<div class=\"flex items-baseline gap-2 mt-3\">\n<span style=\"font-family: Outfit,Inter,sans-serif; text-shadow: 0 0 20px rgba(245,158,11,0.35);\" class=\"text-4xl sm:text-5xl font-extrabold text-amber-400\">42</span>\n<span class=\"text-xs text-amber-200/80 font-medium font-mono\">incidents active</span>\n</div>\n</div>\n<span class=\"text-xs text-emerald-200/70 mt-3 pt-2 border-t border-white/5 flex items-center gap-1.5\">\n<span class=\"w-1.5 h-1.5 rounded-full bg-amber-400\"></span> Under active field dispatch\n</span>\n</div>\n<!-- Metric 2: Response Teams -->\n<div style=\"background: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%); border: 1px solid rgba(16,185,129,0.3); box-shadow: 0 8px 24px rgba(0,0,0,0.35); border-radius: 12px;\" class=\"p-5 flex flex-col justify-between transition-all hover:border-emerald-400/50\">\n<div>\n<div class=\"flex items-center justify-between\">\n<span class=\"text-[13px] font-semibold text-emerald-100/90 tracking-wide\">Registered Response Teams</span>\n<span style=\"background: rgba(16,185,129,0.18); color: #34d399; border: 1px solid rgba(16,185,129,0.4);\" class=\"text-[11px] font-bold px-2 py-0.5 rounded-full\">Active Squads</span>\n</div>\n<div class=\"flex items-baseline gap-2 mt-3\">\n<span style=\"font-family: Outfit,Inter,sans-serif; text-shadow: 0 0 20px rgba(16,185,129,0.35);\" class=\"text-4xl sm:text-5xl font-extrabold text-emerald-400\">188</span>\n<span class=\"text-xs text-emerald-200/80 font-medium font-mono\">fleet units</span>\n</div>\n</div>\n<span class=\"text-xs text-emerald-200/70 mt-3 pt-2 border-t border-white/5 flex items-center gap-1.5\">\n<span class=\"w-1.5 h-1.5 rounded-full bg-emerald-400\"></span> Mobile rescue squads &amp; ambulances\n</span>\n</div>\n<!-- Metric 3: Veterinary Centers -->\n<div style=\"background: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%); border: 1px solid rgba(14,165,233,0.3); box-shadow: 0 8px 24px rgba(0,0,0,0.35); border-radius: 12px;\" class=\"p-5 flex flex-col justify-between transition-all hover:border-sky-400/50\">\n<div>\n<div class=\"flex items-center justify-between\">\n<span class=\"text-[13px] font-semibold text-emerald-100/90 tracking-wide\">Empanelled Veterinary Centers</span>\n<span style=\"background: rgba(14,165,233,0.18); color: #38bdf8; border: 1px solid rgba(14,165,233,0.4);\" class=\"text-[11px] font-bold px-2 py-0.5 rounded-full\">Clinical Hubs</span>\n</div>\n<div class=\"flex items-baseline gap-2 mt-3\">\n<span style=\"font-family: Outfit,Inter,sans-serif; text-shadow: 0 0 20px rgba(14,165,233,0.35);\" class=\"text-4xl sm:text-5xl font-extrabold text-sky-400\">312</span>\n<span class=\"text-xs text-sky-200/80 font-medium font-mono\">poly-clinics</span>\n</div>\n</div>\n<span class=\"text-xs text-emerald-200/70 mt-3 pt-2 border-t border-white/5 flex items-center gap-1.5\">\n<span class=\"w-1.5 h-1.5 rounded-full bg-sky-400\"></span> District clinics &amp; govt dispensaries\n</span>\n</div>\n<!-- Metric 4: Median Dispatch Time -->\n<div style=\"background: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%); border: 1px solid rgba(168,85,247,0.3); box-shadow: 0 8px 24px rgba(0,0,0,0.35); border-radius: 12px;\" class=\"p-5 flex flex-col justify-between transition-all hover:border-purple-400/50\">\n<div>\n<div class=\"flex items-center justify-between\">\n<span class=\"text-[13px] font-semibold text-emerald-100/90 tracking-wide\">Median Dispatch Latency</span>\n<span style=\"background: rgba(168,85,247,0.18); color: #c084fc; border: 1px solid rgba(168,85,247,0.4);\" class=\"text-[11px] font-bold px-2 py-0.5 rounded-full\">Latency</span>\n</div>\n<div class=\"flex items-baseline gap-2 mt-3\">\n<span style=\"font-family: Outfit,Inter,sans-serif; text-shadow: 0 0 20px rgba(168,85,247,0.35);\" class=\"text-4xl sm:text-5xl font-extrabold text-purple-400\">14.8</span>\n<span class=\"text-xs text-purple-200/80 font-medium font-mono\">Minutes</span>\n</div>\n</div>\n<span class=\"text-xs text-emerald-200/70 mt-3 pt-2 border-t border-white/5 flex items-center gap-1.5\">\n<span class=\"w-1.5 h-1.5 rounded-full bg-purple-400\"></span> Combined rural &amp; urban intake latency\n</span>\n</div>\n</div>\n<div class=\"flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 text-xs border-t border-white/10\">\n<div class=\"flex items-center gap-2 text-emerald-200/80 font-medium\">\n<span class=\"text-emerald-400 text-sm\">🛡️</span>\n<span>Statutory Compliance: Audited by Animal Welfare Board of India &amp; State Veterinary Directorates • Sync: 10s intervals</span>\n</div>\n<a style=\"background: rgba(143,227,165,0.12); border: 1px solid rgba(143,227,165,0.28); color: #8fe3a5;\" class=\"font-bold px-3.5 py-1.5 rounded-lg hover:bg-emerald-500/20 transition-all flex items-center gap-1.5 self-start sm:self-auto text-xs\" data-path=\"case-records\" href=\"#case-ledger\">\n          View Operational Network Registry →\n        </a>\n</div>\n</div>\n</section>\n<!-- SECTION 2: PUBLIC CITIZEN SERVICES DIRECTORY (4-Column Grid) -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface\" id=\"citizen-services\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-8\">\n<div class=\"grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4\">\n<!-- Service 1 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">medical_services</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Report an Injured Animal</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Submit immediate geo-tagged incident report with photo upload for street or domestic animals in distress.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"report-an-animal\" href=\"#\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 2 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">agriculture</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Report Abandoned Livestock</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Notify local gaushalas, gram panchayat units, and municipal officers for stranded or abandoned cattle/equines.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"report-an-animal\" href=\"#\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 3 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">local_hospital</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Request Veterinary Assistance</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Connect with the nearest government veterinary hospital, mobile clinic, or tele-triage BVSc doctor.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"veterinary-services\" href=\"#veterinary-network\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 4 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">holiday_village</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Find Nearby Animal Shelter</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Search verified shelters, accredited gaushalas, and canine rehabilitation centers by district jurisdiction.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"gis-map-and-shelters\" href=\"#gis-network\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 5 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">manage_search</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Track a Rescue Case</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Check real-time clinical triage, admission status, and medical case sheet via your 10-digit Case ID.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"case-records\" href=\"#case-ledger\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 6 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">vaccines</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Animal Birth Control &amp; Rabies</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Information and slot booking for municipal ABC sterilization drives and state anti-rabies vaccination clinics.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"animal-health\" href=\"#health-guidelines\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 7 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">handshake</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Volunteer &amp; Foster Network</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Official citizen registration for emergency transport volunteers, foster homes, and community feeder ID cards.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"gis-map-and-shelters\" href=\"#\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n<!-- Service 8 -->\n<div class=\"bg-surface-container-lowest p-5 rounded flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow\">\n<div>\n<div class=\"w-10 h-10 rounded bg-surface-container flex items-center justify-center text-primary mb-3\">\n<span class=\"material-symbols-outlined text-[24px]\">call</span>\n</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-2\">Emergency Helpline Directory</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">State-wise 24×7 animal helpline numbers, SPCA nodal officers, and rapid response units across India.</p>\n</div>\n<a class=\"mt-4 pt-3 inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors border-t border-outline-variant\" data-path=\"report-an-animal\" href=\"#\">\n            Access Service <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n</div>\n</div>\n</section>\n<!-- SECTION 2B: CITIZEN ANIMAL REPORT (Single-Page Module) -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface-container-low\" id=\"report-an-animal\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-8\">\n<div class=\"grid grid-cols-1 lg:grid-cols-12 gap-6 items-start\">\n<!-- Left: Report form -->\n<form class=\"lg:col-span-7 bg-surface-container-lowest p-6 rounded shadow-sm flex flex-col space-y-5\" id=\"citizen-report-form\" novalidate>\n<div class=\"grid grid-cols-1 md:grid-cols-2 gap-4\">\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-name\">Full Name <span class=\"text-error\">*</span></label>\n<input id=\"cr-name\" name=\"name\" type=\"text\" required placeholder=\"e.g. Aniketh Sharma\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\" />\n</div>\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-mobile\">Mobile Number <span class=\"text-error\">*</span></label>\n<input id=\"cr-mobile\" name=\"mobile\" type=\"tel\" required placeholder=\"10-digit mobile\" maxlength=\"10\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\" />\n</div>\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-animal\">Animal Category <span class=\"text-error\">*</span></label>\n<select id=\"cr-animal\" name=\"animal\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\">\n<option value=\"\">Select animal</option>\n<option>Street Dog / Puppy</option>\n<option>Cat / Kitten</option>\n<option>Cattle (Cow / Bull / Calf)</option>\n<option>Goat / Sheep</option>\n<option>Horse / Donkey / Mule</option>\n<option>Bird (Pigeon / Kite / Parrot)</option>\n<option>Wild Animal</option>\n<option>Other</option>\n</select>\n</div>\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-condition\">Condition Observed <span class=\"text-error\">*</span></label>\n<select id=\"cr-condition\" name=\"condition\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\">\n<option value=\"\">Select condition</option>\n<option>Injured / Bleeding</option>\n<option>Sick / Unable to stand</option>\n<option>Stranded in traffic / Railway</option>\n<option>Abused or Muzzled</option>\n<option>Abandoned Livestock</option>\n<option>Dead carcass</option>\n</select>\n</div>\n</div>\n<div class=\"grid grid-cols-1 md:grid-cols-2 gap-4\">\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-urgency\">Emergency Urgency Level <span class=\"text-error\">*</span></label>\n<select id=\"cr-urgency\" name=\"urgency\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\">\n<option value=\"\">Select triage level</option>\n<option>Critical - may not survive without immediate care</option>\n<option>Urgent - needs same-day rescue</option>\n<option>Routine - verify and schedule a visit</option>\n</select>\n</div>\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-pin\">PIN Code <span class=\"text-error\">*</span></label>\n<input id=\"cr-pin\" name=\"pin\" type=\"text\" inputmode=\"numeric\" maxlength=\"6\" required placeholder=\"6-digit PIN\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\" />\n</div>\n</div>\n\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-location\">Location (Landmark / Address) <span class=\"text-error\">*</span></label>\n<div class=\"flex gap-2\">\n<input id=\"cr-location\" name=\"location\" type=\"text\" required placeholder=\"Street, landmark, district\" class=\"flex-1 px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\" />\n<button type=\"button\" id=\"cr-locate\" class=\"px-4 py-2.5 rounded border border-primary text-primary font-label-md text-label-md font-bold whitespace-nowrap hover:bg-surface-container transition-colors\">\n<span class=\"material-symbols-outlined text-[18px] align--2\">my_location</span> Use GPS\n</button>\n</div>\n</div>\n\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-landmark\">Specific Landmark / Nearest Gate or Pole</label>\n<input id=\"cr-landmark\" name=\"landmark\" type=\"text\" placeholder=\"e.g., Opposite Anand Milk Dairy Gate or Near Shyambazar Metro Gate 3\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none\" />\n</div>\n\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-details\">Describe the Incident</label>\n<textarea id=\"cr-details\" name=\"details\" rows=\"4\" placeholder=\"Animal age approx., injury type, traffic risk, who is present at the spot...\" class=\"px-3 py-2.5 font-body-md text-body-md rounded border focus:outline-none resize-y\"></textarea>\n</div>\n\n<div class=\"flex flex-col space-y-1.5\">\n<label class=\"font-label-md text-label-md\" for=\"cr-photo\">Photo / Video Evidence</label>\n<input id=\"cr-photo\" name=\"photo\" type=\"file\" accept=\"image/*,video/*\" multiple class=\"px-3 py-2 font-body-sm text-body-sm rounded border file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-surface-container file:text-on-surface file:font-label-md file:text-label-md\" />\n<span class=\"font-body-sm text-body-sm text-outline\">Optional - but geo-tagged photos reduce verification time by up to 60%.</span>\n</div>\n\n<label class=\"flex items-start gap-2 font-body-sm text-body-sm text-on-surface-variant\">\n<input type=\"checkbox\" id=\"cr-consent\" class=\"mt-1 w-4 h-4 accent-primary\" checked />\n<span>I confirm the information is accurate and I can be contacted on the mobile number above.</span>\n</label>\n\n<div class=\"pt-1 flex flex-wrap items-center gap-4\">\n<button type=\"submit\" class=\"inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-3 rounded font-label-md text-label-md font-bold tracking-wide hover:bg-primary-container transition-colors shadow-sm\">\n<span class=\"material-symbols-outlined text-[20px]\">send</span>\nSUBMIT ANIMAL REPORT\n</button>\n<span class=\"font-body-sm text-body-sm text-outline\">Average dispatch time: 14 min</span>\n</div>\n\n<div id=\"cr-success\" class=\"hidden p-4 rounded border border-primary bg-primary-container text-on-primary font-body-md text-body-md\"></div>\n</form>\n\n<!-- Right: Process + helpline -->\n<div class=\"lg:col-span-5 flex flex-col gap-4\">\n<div class=\"bg-surface-container-lowest p-6 rounded shadow-sm\">\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-4\">How your report moves</h3>\n<ol class=\"flex flex-col space-y-4\">\n<li class=\"flex items-start gap-3\">\n<span class=\"w-7 h-7 shrink-0 rounded-full bg-primary text-on-primary font-label-md text-label-md font-bold grid place-items-center\">1</span>\n<span class=\"font-body-sm text-body-sm text-on-surface-variant\"><b class=\"text-on-surface\">Report raised</b> - Case ID generated instantly and sent to your mobile by SMS.</span>\n</li>\n<li class=\"flex items-start gap-3\">\n<span class=\"w-7 h-7 shrink-0 rounded-full bg-primary text-on-primary font-label-md text-label-md font-bold grid place-items-center\">2</span>\n<span class=\"font-body-sm text-body-sm text-on-surface-variant\"><b class=\"text-on-surface\">District verification</b> - Control room confirms the location within 15 minutes.</span>\n</li>\n<li class=\"flex items-start gap-3\">\n<span class=\"w-7 h-7 shrink-0 rounded-full bg-primary text-on-primary font-label-md text-label-md font-bold grid place-items-center\">3</span>\n<span class=\"font-body-sm text-body-sm text-on-surface-variant\"><b class=\"text-on-surface\">Team assigned</b> - Nearest rescue squad, NGO volunteer, or BVSc doctor dispatched.</span>\n</li>\n<li class=\"flex items-start gap-3\">\n<span class=\"w-7 h-7 shrink-0 rounded-full bg-primary text-on-primary font-label-md text-label-md font-bold grid place-items-center\">4</span>\n<span class=\"font-body-sm text-body-sm text-on-surface-variant\"><b class=\"text-on-surface\">Track it</b> - Live status available under the Rescue Case Ledger on this page.</span>\n</li>\n</ol>\n<a class=\"mt-5 pt-4 border-t border-outline-variant inline-flex items-center gap-1 font-label-md text-label-md font-bold text-primary hover:text-secondary transition-colors\" data-path=\"case-records\" href=\"#case-ledger\">\nTrack an existing Case ID <span class=\"material-symbols-outlined text-[16px]\">arrow_forward</span>\n</a>\n</div>\n\n<div class=\"bg-surface-container-lowest p-6 rounded shadow-sm\">\n<h3 class=\"font-title-lg text-title-lg font-bold text-on-surface mb-3\">Not able to use the form?</h3>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant mb-4\">Call the national animal emergency helpline - available 24x7 in Hindi, English, and regional languages.</p>\n<div class=\"flex flex-col gap-2 font-label-md text-label-md font-bold\">\n<span class=\"flex items-center gap-2 text-primary\"><span class=\"material-symbols-outlined text-[18px]\">call</span> Toll-Free: 1962</span>\n<span class=\"flex items-center gap-2 text-primary\"><span class=\"material-symbols-outlined text-[18px]\">support_agent</span> Alternate: 1800-425-0012</span>\n<span class=\"flex items-center gap-2 text-primary\"><span class=\"material-symbols-outlined text-[18px]\">emergency</span> Police / Animal Welfare: 112</span>\n</div>\n</div>\n</div>\n</div>\n</div>\n</section>\n\n<!-- SECTION 4: GIS MAP & DISTRICT FINDER -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface-container-low\" id=\"gis-network\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-6\">\n\n<!-- Search & Filters -->\n<div class=\"bg-surface-container-lowest p-4 rounded shadow-sm grid grid-cols-1 md:grid-cols-12 gap-3 items-center\">\n<div class=\"md:col-span-4 relative\">\n<span class=\"material-symbols-outlined absolute left-3 top-3 text-outline text-[20px]\">search</span>\n<input class=\"w-full pl-10 pr-3 py-2.5 bg-surface rounded text-body-md font-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest\" placeholder=\"Search by District or City (e.g. Kolkata, Anand, New Delhi)\" type=\"text\">\n</div>\n<div class=\"md:col-span-3 relative\">\n<span class=\"material-symbols-outlined absolute left-3 top-3 text-outline text-[20px]\">pin_drop</span>\n<input class=\"w-full pl-10 pr-3 py-2.5 bg-surface rounded text-body-md font-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest\" placeholder=\"Postal PIN Code\" type=\"text\">\n</div>\n<div class=\"md:col-span-3\">\n<select class=\"w-full px-3 py-2.5 bg-surface rounded text-body-md font-body-md text-on-surface focus:outline-none\">\n<option>All Public Facilities</option>\n<option>State Veterinary Polyclinic</option>\n<option>Registered Gaushala / Sanctuary</option>\n<option>SPCA Canine Rescue Station</option>\n</select>\n</div>\n<div class=\"md:col-span-2\">\n<button class=\"w-full bg-primary text-on-primary py-2.5 px-3 rounded font-label-md text-label-md font-bold flex items-center justify-center gap-1 hover:bg-primary-container transition-colors\">\n<span class=\"material-symbols-outlined text-[18px]\">my_location</span>\n            Detect GPS\n          </button>\n</div>\n</div>\n<!-- Map & Facility Panel -->\n<div class=\"grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch\">\n<!-- Interactive GIS Map Box -->\n<div class=\"lg:col-span-8 bg-surface-container-lowest rounded overflow-hidden shadow-sm flex flex-col\">\n<div class=\"w-full h-[420px] bg-cover bg-center relative\" data-location=\"Kolkata, India\" style=\"background:linear-gradient(135deg,#0b352a 0%,#0f4a3c 45%,#2f9e7e 100%)\">\n<!-- Simulated GIS Control HUD -->\n<div class=\"absolute top-4 left-4 bg-surface-container-lowest/90 backdrop-blur-sm p-3 rounded shadow-sm max-w-xs space-y-1\">\n<span class=\"font-label-sm text-label-sm font-bold text-primary block\">GIS MAP LAYER: ACTIVE VET ASSETS</span>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Showing certified facilities within 25 km radius of municipal center.</p>\n<div class=\"flex items-center gap-3 pt-2 text-label-sm font-label-sm text-on-surface\">\n<span class=\"flex items-center gap-1\"><span class=\"w-2.5 h-2.5 rounded-full inline-block\" style=\"background:#0f5a45\"></span> Hospital</span>\n<span class=\"flex items-center gap-1\"><span class=\"w-2.5 h-2.5 rounded-full inline-block\" style=\"background:#d97706\"></span> Shelter</span>\n\n</div>\n</div>\n</div>\n</div>\n<!-- Selected Facility Inspector -->\n<div class=\"lg:col-span-4 bg-surface-container-lowest rounded p-6 shadow-sm flex flex-col justify-between space-y-4\">\n<div class=\"space-y-4\">\n<div class=\"flex items-center justify-between pb-2\">\n<span class=\"bg-primary text-on-primary font-label-sm text-label-sm font-bold px-2 py-0.5 rounded\">SELECTED RECORD</span>\n<span class=\"font-label-sm text-label-sm text-outline font-mono\">UID: WB-VET-0091</span>\n</div>\n<div>\n<h3 class=\"font-headline-sm text-headline-sm font-bold text-primary\">Salt Lake State Veterinary Polyclinic</h3>\n<p class=\"font-body-sm text-body-sm text-secondary font-semibold mt-1\">Ward 31, Bidhannagar, North 24 Parganas</p>\n</div>\n<div class=\"space-y-2 pt-2 text-body-sm font-body-sm text-on-surface\">\n<div class=\"flex items-start gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5\">schedule</span>\n<span><strong>Operating Hours:</strong> 24×7 Trauma &amp; In-patient Facility</span>\n</div>\n<div class=\"flex items-start gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5\">badge</span>\n<span><strong>Duty Medical Staff:</strong> 4 On-call Surgeons, 6 Veterinary Technicians</span>\n</div>\n<div class=\"flex items-start gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5\">biotech</span>\n<span><strong>Capabilities:</strong> Oxygen Support, Digital X-Ray, Large Animal Hydraulic Hoist</span>\n</div>\n<div class=\"flex items-start gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[18px] shrink-0 mt-0.5\">contact_phone</span>\n<span><strong>Emergency Direct:</strong> +91 33 2337 4102 / Ext 14</span>\n</div>\n</div>\n</div>\n<div class=\"space-y-2 pt-4\">\n<button class=\"w-full bg-primary text-on-primary py-2.5 rounded font-label-md text-label-md font-bold hover:bg-primary-container transition-colors flex items-center justify-center gap-2\">\n<span class=\"material-symbols-outlined text-[18px]\">directions</span>\n              Get Route Navigation\n            </button>\n<button class=\"w-full bg-surface-container text-on-surface py-2.5 rounded font-label-md text-label-md font-bold hover:bg-surface-container-high transition-colors\">\n              Dispatch Referral Case Here\n            </button>\n</div>\n</div>\n</div>\n</div>\n</section>\n<!-- SECTION 5: ANIMAL HEALTH & LIVESTOCK WELFARE (Public Advisory & Knowledge Base) -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface-container-lowest\" id=\"health-guidelines\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-8\">\n<div class=\"grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6\">\n<!-- Advisory 1 -->\n<div class=\"bg-surface-container-low p-6 rounded flex flex-col justify-between space-y-4\">\n<div class=\"space-y-3\">\n<div class=\"w-8 h-8 rounded bg-surface-container flex items-center justify-center text-primary font-bold font-mono\">01</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Street Animal First Aid Protocol</h3>\n<ul class=\"space-y-2 text-body-sm font-body-sm text-on-surface-variant\">\n<li>• Safe containment: approach in low stance; do not crowd traumatized canines.</li>\n<li>• Gentle wound flush: clean surface trauma with sterile saline or Betadine solution.</li>\n<li>• Strict prohibition: avoid human NSAIDs (Ibuprofen/Paracetamol is fatal to pets).</li>\n<li>• Keep animal insulated and warm; wait for certified field squad arrival.</li>\n</ul>\n</div>\n<a class=\"font-label-sm text-label-sm font-bold text-primary hover:underline flex items-center gap-1\" data-path=\"notices\" href=\"#\">\n            Download SOP Manual (PDF 1.2 MB) →\n          </a>\n</div>\n<!-- Advisory 2 -->\n<div class=\"bg-surface-container-low p-6 rounded flex flex-col justify-between space-y-4\">\n<div class=\"space-y-3\">\n<div class=\"w-8 h-8 rounded bg-surface-container flex items-center justify-center text-primary font-bold font-mono\">02</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Livestock Health &amp; Seasonal Diseases</h3>\n<ul class=\"space-y-2 text-body-sm font-body-sm text-on-surface-variant\">\n<li>• Lumpy Skin Disease (LSD): daily skin lesion surveillance and vector spraying.</li>\n<li>• FMD (Foot &amp; Mouth Disease): adhere strictly to the biannual ring vaccination calendar.</li>\n<li>• Milch Cattle Hydration: supply electrolytes during acute heatwave conditions.</li>\n<li>• Immediate isolation of bovine livestock displaying nasal discharge or high fever.</li>\n</ul>\n</div>\n<a class=\"font-label-sm text-label-sm font-bold text-primary hover:underline flex items-center gap-1\" data-path=\"veterinary-services\" href=\"#\">\n            Vaccination Schedule Chart →\n          </a>\n</div>\n<!-- Advisory 3 -->\n<div class=\"bg-surface-container-low p-6 rounded flex flex-col justify-between space-y-4\">\n<div class=\"space-y-3\">\n<div class=\"w-8 h-8 rounded bg-surface-container flex items-center justify-center text-primary font-bold font-mono\">03</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Canine Anti-Rabies &amp; ABC Protocols</h3>\n<ul class=\"space-y-2 text-body-sm font-body-sm text-on-surface-variant\">\n<li>• Community dog vaccination: annual booster with ear-notch identification.</li>\n<li>• Pre- and post-bite management: scrub wound under running tap with carbolic soap for 15 min.</li>\n<li>• Animal Birth Control Rules 2023: mandatory catch-neuter-vaccinate-release to original territory.</li>\n<li>• Designated community feeding locations to prevent territorial disputes.</li>\n</ul>\n</div>\n<a class=\"font-label-sm text-label-sm font-bold text-primary hover:underline flex items-center gap-1\" data-path=\"notices\" href=\"#\">\n            ABC Rules 2023 Gazette →\n          </a>\n</div>\n<!-- Advisory 4 -->\n<div class=\"bg-surface-container-low p-6 rounded flex flex-col justify-between space-y-4\">\n<div class=\"space-y-3\">\n<div class=\"w-8 h-8 rounded bg-surface-container flex items-center justify-center text-primary font-bold font-mono\">04</div>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Emergency Avian &amp; Equine Care</h3>\n<ul class=\"space-y-2 text-body-sm font-body-sm text-on-surface-variant\">\n<li>• Glass-coated manja injuries: cut kite string without pulling; wrap wings in towel.</li>\n<li>• Working equines: restrict heavy load carriage between 11:00 AM – 3:30 PM in summer.</li>\n<li>• Hoof hygiene: clean daily to mitigate bacterial hoof rot during monsoon seasons.</li>\n<li>• Avian dehydration: offer oral electrolyte drops using a sterile needleless syringe.</li>\n</ul>\n</div>\n<a class=\"font-label-sm text-label-sm font-bold text-primary hover:underline flex items-center gap-1\" data-path=\"veterinary-services\" href=\"#\">\n            Equine Care Standards Guide →\n          </a>\n</div>\n</div>\n</div>\n</section>\n<!-- SECTION 6: RECENT RESCUE & WELFARE CASES (Official Case Ledger / Table) -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface\" id=\"case-ledger\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-6\">\n<div class=\"flex flex-col md:flex-row md:items-end justify-between gap-4\">\n<div class=\"flex items-center gap-2\">\n<input class=\"px-3 py-2 bg-surface-container-lowest rounded text-body-sm font-body-sm text-on-surface focus:outline-none\" placeholder=\"Filter by Case ID (e.g. PS-WB-...)\" type=\"text\">\n<button class=\"bg-primary text-on-primary px-4 py-2 rounded font-label-sm text-label-sm font-bold\">Search</button>\n</div>\n</div>\n<!-- Formal Government Table -->\n<div class=\"w-full overflow-x-auto rounded bg-surface-container-lowest shadow-sm\">\n<table class=\"w-full text-left font-body-sm text-body-sm\">\n<thead>\n<tr class=\"bg-surface-container-low text-on-surface font-label-md text-label-md\">\n<th class=\"py-3 px-4\">Case ID</th>\n<th class=\"py-3 px-4\">Date &amp; Time</th>\n<th class=\"py-3 px-4\">District / Location</th>\n<th class=\"py-3 px-4\">Species / Category</th>\n<th class=\"py-3 px-4\">Reported Incident</th>\n<th class=\"py-3 px-4\">Assigned Team</th>\n<th class=\"py-3 px-4\">Clinical Status</th>\n</tr>\n</thead>\n<tbody class=\"text-on-surface\">\n<tr class=\"hover:bg-surface-container-low transition-colors\">\n<td class=\"py-3 px-4 font-mono font-bold text-primary\">PS-WB-9421</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">24 Oct 2024, 09:15</td>\n<td class=\"py-3 px-4 font-medium\">Kolkata, Shambazar</td>\n<td class=\"py-3 px-4\">Canine (Indie Stray)</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">Deep laceration on paw, vehicular trauma</td>\n<td class=\"py-3 px-4\">North Kolkata Squad #04</td>\n<td class=\"py-3 px-4\">\n<span class=\"inline-flex items-center px-2 py-0.5 rounded text-label-sm font-label-sm bg-secondary-fixed text-on-secondary-fixed font-bold\">\n                  [ Under Treatment ]\n                </span>\n</td>\n</tr>\n<tr class=\"hover:bg-surface-container-low transition-colors bg-surface-container-low/30\">\n<td class=\"py-3 px-4 font-mono font-bold text-primary\">PS-GJ-4401</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">24 Oct 2024, 08:30</td>\n<td class=\"py-3 px-4 font-medium\">Anand, Rural Gujarat</td>\n<td class=\"py-3 px-4\">Desi Gir Calf</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">Dehydrated, separated from dam on highway</td>\n<td class=\"py-3 px-4\">Kaira District Mobile Vet Unit</td>\n<td class=\"py-3 px-4\">\n<span class=\"inline-flex items-center px-2 py-0.5 rounded text-label-sm font-label-sm bg-primary-fixed text-on-primary-fixed font-bold\">\n                  [ Admitted to Goshala ]\n                </span>\n</td>\n</tr>\n<tr class=\"hover:bg-surface-container-low transition-colors\">\n<td class=\"py-3 px-4 font-mono font-bold text-primary\">PS-DL-9182</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">23 Oct 2024, 18:40</td>\n<td class=\"py-3 px-4 font-medium\">Hauz Khas, New Delhi</td>\n<td class=\"py-3 px-4\">Canine (Community Dog)</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">Suspected limb fracture, immobile</td>\n<td class=\"py-3 px-4\">South Delhi SPCA Unit</td>\n<td class=\"py-3 px-4\">\n<span class=\"inline-flex items-center px-2 py-0.5 rounded text-label-sm font-label-sm bg-surface-container text-on-surface font-bold\">\n                  [ Closed / Rehabilitated ]\n                </span>\n</td>\n</tr>\n<tr class=\"hover:bg-surface-container-low transition-colors bg-surface-container-low/30\">\n<td class=\"py-3 px-4 font-mono font-bold text-primary\">PS-UP-1029</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">23 Oct 2024, 14:10</td>\n<td class=\"py-3 px-4 font-medium\">Varanasi Rural, UP</td>\n<td class=\"py-3 px-4\">Working Bullock</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">Hoof rot and severe exhaustion</td>\n<td class=\"py-3 px-4\">District Veterinary Dispensary</td>\n<td class=\"py-3 px-4\">\n<span class=\"inline-flex items-center px-2 py-0.5 rounded text-label-sm font-label-sm bg-tertiary-fixed text-on-tertiary-fixed font-bold\">\n                  [ In Recovery ]\n                </span>\n</td>\n</tr>\n<tr class=\"hover:bg-surface-container-low transition-colors\">\n<td class=\"py-3 px-4 font-mono font-bold text-primary\">PS-KA-3319</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">23 Oct 2024, 11:05</td>\n<td class=\"py-3 px-4 font-medium\">Indiranagar, Bengaluru</td>\n<td class=\"py-3 px-4\">Feline (Kitten)</td>\n<td class=\"py-3 px-4 text-on-surface-variant\">Trapped in stormwater drain</td>\n<td class=\"py-3 px-4\">BBMP Animal Rescue Squad</td>\n<td class=\"py-3 px-4\">\n<span class=\"inline-flex items-center px-2 py-0.5 rounded text-label-sm font-label-sm bg-primary-fixed text-on-primary-fixed font-bold\">\n                  [ Rescued &amp; Fostered ]\n                </span>\n</td>\n</tr>\n</tbody>\n</table>\n</div>\n<!-- Action Footer for Ledger -->\n<div class=\"flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-surface-container-low rounded text-body-sm font-body-sm text-on-surface-variant\">\n<span>Displaying 5 of 42 active cases currently deployed across 14 state control rooms.</span>\n<div class=\"flex items-center gap-4\">\n<a class=\"font-label-md text-label-md font-bold text-primary hover:underline flex items-center gap-1\" href=\"#\">\n<span class=\"material-symbols-outlined text-[16px]\">picture_as_pdf</span>\n            Download Monthly Case Gazette (PDF)\n          </a>\n<span class=\"opacity-40\">|</span>\n<a class=\"font-label-md text-label-md font-bold text-primary hover:underline\" href=\"#\">\n            Search Public Archive →\n          </a>\n</div>\n</div>\n</div>\n</section>\n<!-- SECTION 7: VETERINARY NETWORK & CLINICAL TRIAGE -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface-container-lowest\" id=\"veterinary-network\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-8\">\n<div class=\"grid grid-cols-1 lg:grid-cols-12 gap-8 items-center\">\n<!-- Left: Authentic field photo -->\n<div class=\"lg:col-span-6 relative rounded overflow-hidden shadow-sm bg-surface-container\">\n<img alt=\"National livestock disease surveillance and emergency dispatch control room\" class=\"w-full h-[460px] object-cover object-center\" src=\"images/landing/Veterinary.png\">\n<div class=\"p-3 bg-surface-container-lowest text-body-sm font-body-sm text-on-surface-variant\">\n<strong>Command &amp; Control Grid:</strong> State disease surveillance dashboard streaming live outbreak telemetry, vaccination coverage, and emergency dispatch status to district response units.\n          </div>\n</div>\n<!-- Right: Framework Checklist -->\n<div class=\"lg:col-span-6 flex flex-col space-y-5\">\n<div class=\"p-4 bg-surface-container-low rounded space-y-2\">\n<div class=\"flex items-center gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[22px]\">verified_user</span>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Verified BVSc &amp; AH Practitioners</h3>\n</div>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">All clinical interventions, anesthesia approvals, and antibiotic regimens require direct authentication by state-licensed veterinary officers, preventing unqualified quackery.</p>\n</div>\n<div class=\"p-4 bg-surface-container-low rounded space-y-2\">\n<div class=\"flex items-center gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[22px]\">receipt_long</span>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Digital Treatment Sheets &amp; Prescriptions</h3>\n</div>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Complete digitized audit trail for administered anti-serums, rabies vaccines, and controlled pain medications logged to the permanent animal case registry.</p>\n</div>\n<div class=\"p-4 bg-surface-container-low rounded space-y-2\">\n<div class=\"flex items-center gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[22px]\">airport_shuttle</span>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">Mobile Veterinary Dispensaries (MVD)</h3>\n</div>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Fleet of government-aligned mobile surgical ambulances equipped with ultrasonic diagnostics, wound debridement kits, and hydraulic recumbent animal stretchers.</p>\n</div>\n<div class=\"p-4 bg-surface-container-low rounded space-y-2\">\n<div class=\"flex items-center gap-2\">\n<span class=\"material-symbols-outlined text-primary text-[22px]\">shield_with_house</span>\n<h3 class=\"font-title-lg text-title-lg font-bold text-primary\">District Quarantine &amp; Post-Op Monitoring</h3>\n</div>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Structured post-operative confinement protocols to prevent hospital-acquired zoonoses and track daily healing markers before animal territorial repatriation.</p>\n</div>\n<div class=\"pt-2\">\n<button data-psl-login data-psl-role=\"BVSc Vet\" onclick=\"try{parent.postMessage({type:'psl-open-login',role:'BVSc Vet'},'*')}catch(_){}\" class=\"bg-primary text-on-primary px-6 py-3 rounded font-label-md text-label-md font-bold tracking-wide hover:bg-primary-container transition-colors shadow-sm cursor-pointer\">\n              VETERINARY DIRECTORY &amp; CONSULTATION PROTOCOL →\n            </button>\n</div>\n</div>\n</div>\n</div>\n</section>\n<!-- SECTION 8: SANCTUARY & GAUSHALA SPOTLIGHT (Field Context) -->\n<section id=\"sanctuary-spotlight\" class=\"w-full py-10 px-4 lg:px-margin bg-surface-container-low\">\n<div class=\"max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center\">\n<div class=\"lg:col-span-5 flex flex-col space-y-3\">\n<span class=\"font-label-sm text-label-sm font-bold text-secondary uppercase tracking-widest\">Sanctuary Capacity Management</span>\n<h2 class=\"font-headline-md text-headline-md font-bold text-primary\">Ethical Rehabilitation &amp; Bovine Sanctuary Linkage</h2>\n<p class=\"font-body-md text-body-md text-on-surface-variant\">\n          PashuSahay maintains continuous telemetry with over 1,400 registered gaushalas across Gujarat, Rajasthan, and Haryana. Recovering indigenous cattle, calves, and retired draft animals receive lifelong dignified pasture care and feed subsidies.\n        </p>\n<div class=\"pt-2 flex items-center gap-4 text-body-sm font-body-sm text-on-surface\">\n<div>\n<span class=\"block font-bold text-headline-sm text-primary\">1,420+</span>\n<span>Registered Gaushalas</span>\n</div>\n<div class=\"h-8 w-px bg-outline-variant\"></div>\n<div>\n<span class=\"block font-bold text-headline-sm text-primary\">48,000+</span>\n<span>Cattle Maintained</span>\n</div>\n<div class=\"h-8 w-px bg-outline-variant\"></div>\n<div>\n<span class=\"block font-bold text-headline-sm text-primary\">100%</span>\n<span>VCI Tagged</span>\n</div>\n</div>\n</div>\n<div class=\"lg:col-span-7 overflow-hidden rounded shadow-sm bg-surface-container-lowest\">\n\n<div class=\"p-3 text-label-sm font-label-sm text-on-surface-variant flex items-center justify-between\">\n<span>Official Gir Sanctuary Unit, Kathiawar Region • Real-time forage &amp; medical telemetry linked to PashuSahay</span>\n<span class=\"font-mono text-primary font-bold\">STATE REG #GJ-AH-2021-99</span>\n</div>\n</div>\n</div>\n</section>\n<!-- SECTION 10: OFFICIAL NOTICES, GAZETTES & CIRCULARS -->\n<section class=\"w-full py-12 px-4 lg:px-margin bg-surface\" id=\"notices\">\n<div class=\"max-w-7xl mx-auto flex flex-col space-y-6\">\n<div class=\"bg-surface-container-lowest rounded shadow-sm\">\n<!-- Notice 1 -->\n<div class=\"p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-container-low transition-colors\">\n<div class=\"flex items-start gap-4\">\n<span class=\"material-symbols-outlined text-secondary text-[28px] shrink-0 mt-1\">description</span>\n<div>\n<div class=\"flex items-center gap-2\">\n<span class=\"font-label-sm text-label-sm font-bold text-secondary\">Circular #08/2024</span>\n<span class=\"text-body-sm text-body-sm text-outline\">Date: 22 Oct 2024</span>\n</div>\n<h4 class=\"font-title-md text-title-md font-bold text-on-surface\">Revised Standard Operating Procedures for Municipal Animal Birth Control (ABC) Implementation</h4>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Includes mandatory post-op stay durations, CCTV monitoring in surgical suites, and humane cage transportation criteria.</p>\n</div>\n</div>\n<a class=\"shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-container text-primary rounded font-label-sm text-label-sm font-bold hover:bg-surface-container-high transition-colors\" href=\"#\">\n<span class=\"material-symbols-outlined text-[16px]\">download</span>\n            PDF (240 KB)\n          </a>\n</div>\n<!-- Notice 2 -->\n<div class=\"p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-container-low transition-colors\">\n<div class=\"flex items-start gap-4\">\n<span class=\"material-symbols-outlined text-secondary text-[28px] shrink-0 mt-1\">description</span>\n<div>\n<div class=\"flex items-center gap-2\">\n<span class=\"font-label-sm text-label-sm font-bold text-secondary\">Advisory #14/2024</span>\n<span class=\"text-body-sm text-body-sm text-outline\">Date: 18 Oct 2024</span>\n</div>\n<h4 class=\"font-title-md text-title-md font-bold text-on-surface\">State-wide Surveillance and Ring Vaccination Protocol for Bovine Lumpy Skin Disease</h4>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Guidelines for cattle movement restrictions, goat pox vaccine dosage, and mandatory biosecurity in dairy clusters.</p>\n</div>\n</div>\n<a class=\"shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-container text-primary rounded font-label-sm text-label-sm font-bold hover:bg-surface-container-high transition-colors\" href=\"#\">\n<span class=\"material-symbols-outlined text-[16px]\">download</span>\n            PDF (410 KB)\n          </a>\n</div>\n<!-- Notice 3 -->\n<div class=\"p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-container-low transition-colors\">\n<div class=\"flex items-start gap-4\">\n<span class=\"material-symbols-outlined text-secondary text-[28px] shrink-0 mt-1\">description</span>\n<div>\n<div class=\"flex items-center gap-2\">\n<span class=\"font-label-sm text-label-sm font-bold text-secondary\">Circular #07/2024</span>\n<span class=\"text-body-sm text-body-sm text-outline\">Date: 12 Oct 2024</span>\n</div>\n<h4 class=\"font-title-md text-title-md font-bold text-on-surface\">Mandatory Microchipping and Registration Guidelines for Rescued Working Equines</h4>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Rules for horse and mule digital IDs, annual fitness certificates, and humane working hour regulations.</p>\n</div>\n</div>\n<a class=\"shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-container text-primary rounded font-label-sm text-label-sm font-bold hover:bg-surface-container-high transition-colors\" href=\"#\">\n<span class=\"material-symbols-outlined text-[16px]\">download</span>\n            PDF (180 KB)\n          </a>\n</div>\n<!-- Notice 4 -->\n<div class=\"p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-surface-container-low transition-colors\">\n<div class=\"flex items-start gap-4\">\n<span class=\"material-symbols-outlined text-secondary text-[28px] shrink-0 mt-1\">description</span>\n<div>\n<div class=\"flex items-center gap-2\">\n<span class=\"font-label-sm text-label-sm font-bold text-secondary\">Public Notice</span>\n<span class=\"text-body-sm text-body-sm text-outline\">Date: 05 Oct 2024</span>\n</div>\n<h4 class=\"font-title-md text-title-md font-bold text-on-surface\">Schedule of Free Rabies Vaccination Camps across North and Central Kolkata Wards</h4>\n<p class=\"font-body-sm text-body-sm text-on-surface-variant\">Timetable of mobile veterinary vans for free canine and feline anti-rabies immunization from 1 Nov to 15 Nov.</p>\n</div>\n</div>\n<a class=\"shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-surface-container text-primary rounded font-label-sm text-label-sm font-bold hover:bg-surface-container-high transition-colors\" href=\"#\">\n<span class=\"material-symbols-outlined text-[16px]\">download</span>\n            PDF (150 KB)\n          </a>\n</div>\n</div>\n</div>\n</section>\n\n</div></main><!-- AI ASSIST -->\n<div id=\"ai-chat-f\" class=\"ai-hidden fixed bottom-24 right-8 z-[70] w-80 sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-lg shadow-xl overflow-hidden\">\n<div class=\"bg-primary text-on-primary px-4 py-3 flex items-center gap-3 border-b-2 border-secondary\">\n<span class=\"relative shrink-0\">\n<img id=\"ai-chat-avatar-f\" alt=\"PashuSahay AI\" class=\"w-10 h-10 rounded-full object-cover ring-2 ring-white/40 bg-surface-container\" src=\"images/Icon/female_ai_help_desk.jpg\">\n<span class=\"absolute bottom-0 right-0 w-3 h-3 rounded-full bg-secondary-fixed border-2 border-primary animate-pulse\"></span>\n</span>\n<div class=\"flex-1 min-w-0\">\n<div id=\"ai-chat-name-f\" class=\"font-title-md text-title-md font-bold truncate leading-tight\">Anaya Sen AI</div>\n<div class=\"flex items-center gap-1.5 font-label-sm text-label-sm opacity-95\"><span id=\"ai-chat-role-f\" class=\"truncate\">PashuSahay Animal Medical AI</span></div>\n</div>\n<div class=\"flex items-center gap-0.5 bg-white/15 rounded-full p-0.5\">\n<button class=\"ai-sw on\" data-ai=\"0\">Female</button>\n<button class=\"ai-sw\" data-ai=\"1\">Male</button>\n</div>\n<button id=\"ai-close-f\" aria-label=\"Close chat\" class=\"w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center\"><span class=\"material-symbols-outlined text-[20px]\">close</span></button>\n</div>\n<div id=\"ai-msgs-f\" class=\"h-64 overflow-y-auto p-3 space-y-2 bg-surface\"></div>\n<div class=\"px-2.5 pt-2 flex flex-wrap gap-1.5\">\n<a data-path=\"report-an-animal\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-secondary text-on-secondary font-label-sm text-label-sm font-bold\">Report Emergency</a>\n<a data-path=\"case-records\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Track Case ID</a>\n<a href=\"tel:1962\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Call 1962</a>\n</div>\n<div class=\"p-2.5 flex gap-2\">\n<input id=\"ai-input-f\" type=\"text\" placeholder=\"Type your message…\" class=\"flex-1 min-w-0 px-3 py-2 rounded border border-outline-variant font-body-sm text-body-sm focus:outline-none\">\n<button id=\"ai-send-f\" aria-label=\"Send\" class=\"w-10 h-10 shrink-0 rounded bg-primary text-on-primary flex items-center justify-center hover:bg-primary-container transition-colors\"><span class=\"material-symbols-outlined text-[20px]\">send</span></button>\n</div>\n</div>\n<div id=\"ai-chat-m\" class=\"ai-hidden fixed bottom-24 right-8 z-[70] w-80 sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-lg shadow-xl overflow-hidden\">\n<div class=\"bg-primary text-on-primary px-4 py-3 flex items-center gap-3 border-b-2 border-secondary\">\n<span class=\"relative shrink-0\">\n<img id=\"ai-chat-avatar-m\" alt=\"PashuSahay AI\" class=\"w-10 h-10 rounded-full object-cover ring-2 ring-white/40 bg-surface-container\" src=\"images/Icon/male_ai_help_desk.png\">\n<span class=\"absolute bottom-0 right-0 w-3 h-3 rounded-full bg-secondary-fixed border-2 border-primary animate-pulse\"></span>\n</span>\n<div class=\"flex-1 min-w-0\">\n<div id=\"ai-chat-name-m\" class=\"font-title-md text-title-md font-bold truncate leading-tight\">Arjun AI</div>\n<div class=\"flex items-center gap-1.5 font-label-sm text-label-sm opacity-95\"><span id=\"ai-chat-role-m\" class=\"truncate\">PashuSahay First Aid & Rescue AI</span></div>\n</div>\n<div class=\"flex items-center gap-0.5 bg-white/15 rounded-full p-0.5\">\n<button class=\"ai-sw\" data-ai=\"0\">Female</button>\n<button class=\"ai-sw on\" data-ai=\"1\">Male</button>\n</div>\n<button id=\"ai-close-m\" aria-label=\"Close chat\" class=\"w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center\"><span class=\"material-symbols-outlined text-[20px]\">close</span></button>\n</div>\n<div id=\"ai-msgs-m\" class=\"h-64 overflow-y-auto p-3 space-y-2 bg-surface\"></div>\n<div class=\"px-2.5 pt-2 flex flex-wrap gap-1.5\">\n<a data-path=\"report-an-animal\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-secondary text-on-secondary font-label-sm text-label-sm font-bold\">Report Emergency</a>\n<a data-path=\"case-records\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Track Case ID</a>\n<a href=\"tel:1962\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Call 1962</a>\n</div>\n<div class=\"p-2.5 flex gap-2\">\n<input id=\"ai-input-m\" type=\"text\" placeholder=\"Type your message…\" class=\"flex-1 min-w-0 px-3 py-2 rounded border border-outline-variant font-body-sm text-body-sm focus:outline-none\">\n<button id=\"ai-send-m\" aria-label=\"Send\" class=\"w-10 h-10 shrink-0 rounded bg-primary text-on-primary flex items-center justify-center hover:bg-primary-container transition-colors\"><span class=\"material-symbols-outlined text-[20px]\">send</span></button>\n</div>\n</div>\n<div id=\"ai-pill\" class=\"fixed bottom-5 right-8 z-[70] flex items-center gap-2.5 max-w-xs sm:max-w-sm\">\n<span class=\"min-w-0 ai-plain text-right\">\n<span id=\"ai-text\" class=\"block font-body-sm text-body-sm text-on-surface\">Hi! I am Anaya. Need help?</span>\n</span>\n<button id=\"ai-icon\" aria-label=\"Open AI chat\" class=\"shrink-0 cursor-pointer\">\n<img id=\"ai-avatar\" alt=\"AI assistant\" class=\"w-16 h-16 rounded-full object-cover border-2 border-primary bg-surface-container\" src=\"images/Icon/female_ai_help_desk.jpg\">\n</button>\n</div>\n<footer class=\"w-full bg-primary text-on-primary pt-12 pb-8\"><div class=\"max-w-7xl mx-auto px-4 lg:px-margin\"><div class=\"pb-8 mb-8 bg-primary-container p-6 rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-4\"><div class=\"flex flex-col\"><span class=\"font-headline-sm text-headline-sm font-bold text-on-primary\">PashuSahay — Digital Animal Welfare Network</span><span class=\"font-body-md text-body-md text-on-primary-container\">National Animal Welfare, Livestock Health &amp; Emergency Response Digital Infrastructure</span></div><div class=\"flex items-center gap-3\"><a class=\"bg-secondary text-on-secondary px-4 py-2 rounded font-label-md text-label-md font-semibold hover:bg-on-secondary-container transition-colors\" data-path=\"report-an-animal\" href=\"#\">Emergency SOS</a><a class=\"bg-surface-container-lowest text-primary px-4 py-2 rounded font-label-md text-label-md font-semibold hover:bg-surface-container-low transition-colors\" data-path=\"helpdesk\" href=\"#\">National Helpdesk</a></div></div><div class=\"grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 mb-12\"><div class=\"flex flex-col\"><h4 class=\"font-title-md text-title-md font-bold text-secondary-fixed mb-4\">Citizen Services</h4><ul class=\"space-y-2 font-body-sm text-body-sm text-on-primary-fixed-variant\"><li class=\"hover:text-on-primary\"><a data-path=\"report-an-animal\" href=\"#\">Report Injured Animal</a></li><li class=\"hover:text-on-primary\"><a data-path=\"case-records\" href=\"#\">Track Case ID</a></li><li class=\"hover:text-on-primary\"><a data-path=\"gis-map-and-shelters\" href=\"#\">Nearby Shelters</a></li><li class=\"hover:text-on-primary\"><a data-path=\"ambulance-request\" href=\"#\">Ambulance Request</a></li><li class=\"hover:text-on-primary\"><a data-path=\"cattle-registry\" href=\"#\">Cattle Registry</a></li></ul></div><div class=\"flex flex-col\"><h4 class=\"font-title-md text-title-md font-bold text-secondary-fixed mb-4\">Veterinary Network</h4><ul class=\"space-y-2 font-body-sm text-body-sm text-on-primary-fixed-variant\"><li class=\"hover:text-on-primary\"><a data-path=\"practitioner-directory\" href=\"#\">BVSc Practitioner Directory</a></li><li class=\"hover:text-on-primary\"><a data-path=\"veterinary-services\" href=\"#\">Tele-Triage Services</a></li><li class=\"hover:text-on-primary\"><a data-path=\"disease-reporting\" href=\"#\">Disease Reporting (NADRS)</a></li><li class=\"hover:text-on-primary\"><a data-path=\"mobile-ambulances\" href=\"#\">Mobile Ambulances</a></li><li class=\"hover:text-on-primary\"><a data-path=\"vaccination-schedules\" href=\"#\">Vaccination Schedules</a></li></ul></div><div class=\"flex flex-col\"><h4 class=\"font-title-md text-title-md font-bold text-secondary-fixed mb-4\">Government &amp; Municipal</h4><ul class=\"space-y-2 font-body-sm text-body-sm text-on-primary-fixed-variant\"><li class=\"hover:text-on-primary\"><a data-path=\"spca-coordination\" href=\"#\">SPCA Coordination</a></li><li class=\"hover:text-on-primary\"><a data-path=\"census\" href=\"#\">ULB Stray Animal Census</a></li><li class=\"hover:text-on-primary\"><a data-path=\"husbandry-offices\" href=\"#\">District Animal Husbandry Offices</a></li><li class=\"hover:text-on-primary\"><a data-path=\"nodal-officers\" href=\"#\">State Nodal Officers</a></li><li class=\"hover:text-on-primary\"><a data-path=\"panchayat-livestock\" href=\"#\">Gram Panchayat Units</a></li></ul></div><div class=\"flex flex-col\"><h4 class=\"font-title-md text-title-md font-bold text-secondary-fixed mb-4\">Information &amp; Rules</h4><ul class=\"space-y-2 font-body-sm text-body-sm text-on-primary-fixed-variant\"><li class=\"hover:text-on-primary\"><a data-path=\"welfare-act-guidelines\" href=\"#\">Animal Welfare Act Guidelines</a></li><li class=\"hover:text-on-primary\"><a data-path=\"rabies-protocol\" href=\"#\">National Rabies Protocol</a></li><li class=\"hover:text-on-primary\"><a data-path=\"first-aid-handbooks\" href=\"#\">First Aid Handbooks</a></li><li class=\"hover:text-on-primary\"><a data-path=\"notices\" href=\"#\">Official Gazette Notices</a></li><li class=\"hover:text-on-primary\"><a data-path=\"open-data\" href=\"#\">Open Data &amp; APIs</a></li></ul></div><div class=\"flex flex-col\"><h4 class=\"font-title-md text-title-md font-bold text-secondary-fixed mb-4\">Institutional Governance</h4><ul class=\"space-y-2 font-body-sm text-body-sm text-on-primary-fixed-variant\"><li class=\"hover:text-on-primary\"><a data-path=\"home\" href=\"#\">About PashuSahay</a></li><li class=\"hover:text-on-primary\"><a data-path=\"accessibility\" href=\"#\">Accessibility Statement</a></li><li class=\"hover:text-on-primary\"><a data-path=\"rti\" href=\"#\">Right to Information (RTI)</a></li><li class=\"hover:text-on-primary\"><a data-path=\"privacy-policy\" href=\"#\">Privacy Policy</a></li><li class=\"hover:text-on-primary\"><a data-path=\"terms\" href=\"#\">Terms of Service &amp; Disclaimer</a></li></ul></div></div><div class=\"pt-8 mt-4 bg-primary flex flex-col md:flex-row items-center justify-between gap-4 font-body-sm text-body-sm text-primary-fixed-dim\"><p>Website content managed by Department of Animal Welfare &amp; Veterinary Infrastructure • Designed for Citizen Accessibility (GIGW Compliant)</p><p>Portal Version 3.4.1 • Last Updated: 24 October 2024</p></div></div></footer><script id=\"page-router\">\n(function () {\n  /* ---- Single-page router: data-path links jump inside this page only ---- */\n  var MAP = {\n    'home': '',\n    'citizen-services': 'citizen-services',\n    'report-an-animal': 'report-an-animal',\n    'animal-rescue': 'report-an-animal',\n    'case-records': 'case-ledger',\n    'gis-map-and-shelters': 'gis-network',\n    'veterinary-services': 'veterinary-network',\n    'animal-health': 'health-guidelines',\n    'notices': 'notices',\n\n\n    'welfare-act-guidelines': 'health-guidelines',\n    'rabies-protocol': 'health-guidelines',\n    'vaccination-schedules': 'health-guidelines',\n    'first-aid-handbooks': 'health-guidelines',\n    'disease-reporting': 'health-guidelines',\n    'ambulance-request': 'veterinary-network',\n    'mobile-ambulances': 'veterinary-network',\n    'practitioner-directory': 'veterinary-network',\n    'husbandry-offices': 'veterinary-network',\n    'census': 'gis-network',\n    'cattle-registry': 'citizen-services'\n  };\n\n  var nav = document.querySelector('nav[data-active-classes]');\n  var ACTIVE = nav ? nav.getAttribute('data-active-classes').split(/\\s+/) : [];\n  var INACTIVE = ['text-on-surface-variant', 'hover:text-primary', 'font-title-md', 'text-body-md'];\n\n  function scrollPageTo(y) {\n    var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);\n    y = Math.max(0, Math.min(y, max));\n    if ('scrollBehavior' in document.documentElement.style) {\n      window.scrollTo({ top: y, behavior: 'instant' });\n    } else {\n      window.scrollTo(0, y);\n    }\n  }\n\n  function jumpTo(el) {\n    var hdr = document.querySelector('header');\n    var off = (hdr ? hdr.offsetHeight : 0) + 12;\n    var top = el.getBoundingClientRect().top + window.pageYOffset - off;\n    scrollPageTo(top);\n  }\n\n  function findTarget(path) {\n    if (path in MAP) {\n      var id = MAP[path];\n      return id ? document.getElementById(id) : null;\n    }\n    return document.getElementById(path);\n  }\n\n  /* ---- Tab-style SPA: each button shows its own section(s), no scrolling ---- */\n  var SHOW = {\n    'home-hero': ['home-hero', 'telemetry'],\n    'citizen-services': ['citizen-services'],\n    'report-an-animal': ['report-an-animal'],\n    'gis-network': ['gis-network', 'sanctuary-spotlight'],\n    'veterinary-network': ['veterinary-network'],\n    'health-guidelines': ['health-guidelines'],\n    'case-ledger': ['case-ledger'],\n    'sanctuary-spotlight': ['sanctuary-spotlight'],\n    'notices': ['notices']\n  };\n  var ALL_SECTIONS = null;\n  function allSections() {\n    if (!ALL_SECTIONS) ALL_SECTIONS = document.querySelectorAll('section[id]');\n    return ALL_SECTIONS;\n  }\n  function showForPath(path) {\n    var key = (path in MAP) ? MAP[path] : path;\n    if (!key) key = 'home-hero';\n    if (SHOW[key]) {\n      var ids = SHOW[key];\n      var list = allSections();\n      Array.prototype.forEach.call(list, function (sec) {\n        sec.classList.toggle('spa-hide', ids.indexOf(sec.id) < 0);\n      });\n      scrollPageTo(0);\n      return;\n    }\n    var solo = document.getElementById(key);\n    if (solo && solo.tagName === 'SECTION') {\n      var list2 = allSections();\n      Array.prototype.forEach.call(list2, function (sec) {\n        sec.classList.toggle('spa-hide', sec !== solo);\n      });\n      scrollPageTo(0);\n      return;\n    }\n    showForPath('home');\n  }\n\n  document.addEventListener('click', function (e) {\n    var a = e.target.closest ? e.target.closest('a[data-path]') : null;\n    if (!a) return;\n    e.preventDefault();\n    var path = a.getAttribute('data-path');\n\n    /* nav active state */\n    if (nav && nav.contains(a)) {\n      Array.prototype.forEach.call(nav.querySelectorAll('a[data-path]'), function (x) {\n        ACTIVE.forEach(function (c) { x.classList.remove(c); });\n        INACTIVE.forEach(function (c) { x.classList.remove(c); });\n        if (x === a) { ACTIVE.forEach(function (c) { x.classList.add(c); }); }\n        else { INACTIVE.forEach(function (c) { x.classList.add(c); }); }\n      });\n    }\n\n    /* show this button's own section(s) - no page scroll */\n    showForPath(path);\n  });\n\n  /* initial view: home only */\n  showForPath('home');\n\n  /* ---- AI: separate Female / Male chatboxes ---- */\n  var AI_PERSONAS = [\n    { img: 'images/Icon/female_ai_help_desk.jpg', name: 'Anaya Sen AI', role: 'PashuSahay Animal Medical AI', msg: 'Hello, I am Anaya Sen AI, your specialized animal medical assistant. I read attached lab reports, PDFs, TXT/CSV and DICOM metadata locally; photos are analysed only when a local vision model is available. I then help with diagnosis, species-specific doses, wound care, vaccination and zoonoses prevention.' },\n    { img: 'images/Icon/male_ai_help_desk.png', name: 'Arjun AI', role: 'PashuSahay First Aid & Rescue AI', msg: 'Hello, I am Arjun AI, your animal emergency first-aid and rescue assistant. I read attached PDFs, TXT reports and DICOM metadata locally; wound photos are analysed only when a local vision model is available. I then assess rescue urgency and guide safe handling, first aid and 1962 ambulance dispatch based only on the analysed evidence.' }\n  ];\n  var AI_SPAM = [\n    { img: 'images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Hi! I am Anaya Sen AI. Animal medical help?' },\n    { img: 'images/Icon/male_ai_help_desk.png', p: 1, msg: 'Hi! I am Arjun AI. Animal first aid?' },\n    { img: 'images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: পশু চিকিৎসা সাহায্য লাগবে?' },\n    { img: 'images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: পশু প্রাথমিক চিকিৎসা লাগবে?' },\n    { img: 'images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: पशु चिकित्सा मदद चाहिए?' },\n    { img: 'images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: पशु प्राथमिक चिकित्सा मदद चाहिए?' }\n  ];\n  var aiSpamIdx = 0;\n  function aiSpamShow(s) {\n    var box = document.getElementById('ai-text');\n    if (!box) return;\n    box.innerHTML = '';\n    var words = s.msg.split(' ');\n    for (var k = 0; k < words.length; k++) {\n      var sp = document.createElement('span');\n      sp.className = 'ai-w';\n      sp.style.animationDelay = ((words.length - 1 - k) * 0.09) + 's';\n      sp.textContent = words[k];\n      box.appendChild(sp);\n      box.appendChild(document.createTextNode(' '));\n    }\n  }\n  function aiBoxId(i) { return i === 0 ? 'ai-chat-f' : 'ai-chat-m'; }\n  function aiAddMsg(i, text, mine) {\n    var box = document.getElementById(i === 0 ? 'ai-msgs-f' : 'ai-msgs-m');\n    var d = document.createElement('div');\n    d.className = mine ? 'ai-bubble-u' : 'ai-bubble-b';\n    if (mine) { d.textContent = text; } else { d.innerHTML = (window.pslRenderMd ? window.pslRenderMd(text) : String(text).replace(/</g, '&lt;')); }\n    box.appendChild(d);\n    box.scrollTop = box.scrollHeight;\n  }\n  function aiAnyOpen() {\n    return !document.getElementById('ai-chat-f').classList.contains('ai-hidden') ||\n      !document.getElementById('ai-chat-m').classList.contains('ai-hidden');\n  }\n  function aiOpen(i) {\n    document.getElementById('ai-chat-f').classList.toggle('ai-hidden', i !== 0);\n    document.getElementById('ai-chat-m').classList.toggle('ai-hidden', i !== 1);\n    document.getElementById('ai-pill').classList.add('chat-open');\n    var sw = document.querySelectorAll('.ai-sw');\n    Array.prototype.forEach.call(sw, function (b) {\n      b.classList.toggle('on', b.getAttribute('data-ai') === String(i));\n    });\n  }\n  function aiCloseAll() {\n    document.getElementById('ai-chat-f').classList.add('ai-hidden');\n    document.getElementById('ai-chat-m').classList.add('ai-hidden');\n    document.getElementById('ai-pill').classList.remove('chat-open');\n  }\n    function aiSendBox(i, replay) {\n    var input = document.getElementById(i === 0 ? 'ai-input-f' : 'ai-input-m');\n    var text = replay && replay.text != null ? String(replay.text) : input.value.trim();\n    var slot = i === 1 ? 1 : 0;\n    var files = replay && replay.files\n      ? replay.files.slice()\n      : ((window.pslChatAttachments && window.pslChatAttachments[slot]) ? window.pslChatAttachments[slot].slice() : []);\n    if (!text && !files.length) return;\n    var question = text || ('Please read the attached animal medical file' + (files.length > 1 ? 's' : '') + ' and advise.');\n    var shown = question + (files.length ? '\\n\\n[Attached: ' + files.map(function (f) { return f.name; }).join(', ') + ']' : '');\n    aiAddMsg(i, shown, true);\n    input.value = '';\n    if (window.pslChatAttachments) window.pslChatAttachments[slot] = [];\n    if (window.pslChatFileNotice && window.pslChatFileNotice[slot]) {\n      aiAddMsg(i, '⚠ ' + window.pslChatFileNotice[slot], false);\n      window.pslChatFileNotice[slot] = '';\n    }\n    var chips = document.querySelector('#' + (i === 0 ? 'ai-chat-f' : 'ai-chat-m') + ' .ai-attach-chips');\n    if (chips) { chips.style.display = 'none'; chips.innerHTML = ''; }\n    var box = document.getElementById(i === 0 ? 'ai-msgs-f' : 'ai-msgs-m');\n    var typing = document.createElement('div');\n    typing.className = 'ai-bubble-b';\n    typing.textContent = files.length ? 'Reading files locally...' : 'Typing...';\n    box.appendChild(typing);\n    box.scrollTop = box.scrollHeight;\n    var finish = function (reply) {\n      if (window.pslLastFileAnalysis && window.pslLastFileAnalysis.summary) {\n        var scan = document.createElement('div');\n        scan.className = 'ai-bubble-b';\n        scan.textContent = '📂 ' + window.pslLastFileAnalysis.summary;\n        box.insertBefore(scan, typing);\n      }\n      if (window.pslLastFileAnalysis && window.pslLastFileAnalysis.skipped_files && window.pslLastFileAnalysis.skipped_files.length) {\n        var skippedNote = document.createElement('div');\n        skippedNote.className = 'ai-bubble-b';\n        skippedNote.textContent = '⚠ Skipped, not analysed: ' + window.pslLastFileAnalysis.skipped_files.join('; ');\n        box.insertBefore(skippedNote, typing);\n      }\n      if (window.pslRenderMd) typing.innerHTML = window.pslRenderMd(reply); else typing.textContent = reply;\n      box.scrollTop = box.scrollHeight;\n    };\n    var fail = function (err) {\n      var detail = '';\n      if (err && (err.name === 'AbortError' || /abort/i.test(String(err)))) {\n        detail = 'Local AI took too long to answer. ';\n      } else if (err && err.message) {\n        detail = String(err.message) + ' ';\n      } else if (err) {\n        detail = String(err) + ' ';\n      }\n      typing.className = 'ai-bubble-b';\n      typing.textContent = '';\n      var msg = document.createElement('div');\n      msg.textContent = files.length\n        ? ('Attachment not analysed. ' + detail + 'No file result was produced - please retry.')\n        : ('Local AI is unavailable. ' + detail + 'Please retry.');\n      var retry = document.createElement('button');\n      retry.type = 'button';\n      retry.textContent = 'Retry';\n      retry.style.cssText = 'margin-top:8px;border:1px solid #0f5a45;background:#eef7f2;color:#0b352a;border-radius:999px;padding:5px 12px;font-size:11px;font-weight:700;cursor:pointer;';\n      retry.addEventListener('click', function () {\n        retry.disabled = true;\n        if (typing.parentNode) typing.parentNode.removeChild(typing);\n        aiSendBox(i, { text: text, files: files });\n      });\n      typing.appendChild(msg);\n      typing.appendChild(retry);\n      box.scrollTop = box.scrollHeight;\n    };\n    var askNow = function () { window.pslAskAI(question, i, files).then(finish, fail); };\n    if (typeof window.pslAskAI !== 'function') {\n      setTimeout(function () {\n        if (typeof window.pslAskAI === 'function') askNow();\n        else fail(new Error('Local AI bridge not ready'));\n      }, 1500);\n      return;\n    }\n    askNow();\n  }  var aiPill = document.getElementById('ai-pill');\n  if (aiPill) {\n    aiSpamShow(AI_SPAM[0]);\n    aiAddMsg(0, AI_PERSONAS[0].msg, false);\n    aiAddMsg(1, AI_PERSONAS[1].msg, false);\n    var aiShown = true;\n    setInterval(function () {\n      if (aiAnyOpen()) return;\n      aiShown = !aiShown;\n      if (aiShown) {\n        aiSpamIdx = (aiSpamIdx + 1) % AI_SPAM.length;\n        var step = AI_SPAM[aiSpamIdx];\n        document.getElementById('ai-avatar').src = step.img;\n        aiSpamShow(step);\n      }\n      aiPill.style.opacity = aiShown ? '1' : '0';\n      aiPill.style.pointerEvents = aiShown ? 'auto' : 'none';\n    }, 3000);\n    document.getElementById('ai-icon').addEventListener('click', function () {\n      aiOpen(AI_SPAM[aiSpamIdx].p);\n    });\n    var aiCloseIds = ['ai-close-f', 'ai-close-m'];\n    for (var ci = 0; ci < aiCloseIds.length; ci++) {\n      document.getElementById(aiCloseIds[ci]).addEventListener('click', aiCloseAll);\n    }\n    var swBtns = document.querySelectorAll('.ai-sw');\n    Array.prototype.forEach.call(swBtns, function (b) {\n      b.addEventListener('click', function () {\n        aiOpen(parseInt(b.getAttribute('data-ai'), 10));\n      });\n    });\n    var sendPairs = [['ai-send-f', 0], ['ai-send-m', 1]];\n    for (var si = 0; si < sendPairs.length; si++) {\n      (function (pair) {\n        document.getElementById(pair[0]).addEventListener('click', function () { aiSendBox(pair[1]); });\n      })(sendPairs[si]);\n    }\n    var inputPairs = [['ai-input-f', 0], ['ai-input-m', 1]];\n    for (var ii = 0; ii < inputPairs.length; ii++) {\n      (function (pair) {\n        document.getElementById(pair[0]).addEventListener('keydown', function (e) {\n          if (e.key === 'Enter') aiSendBox(pair[1]);\n        });\n      })(inputPairs[ii]);\n    }\n  }\n\n/* ---- Citizen Animal Report form ---- */\n  var form = document.getElementById('citizen-report-form');\n  var box = document.getElementById('cr-success');\n  if (form && box) {\n    form.addEventListener('submit', function (e) {\n      e.preventDefault();\n      var required = ['cr-name', 'cr-mobile', 'cr-animal', 'cr-condition', 'cr-urgency', 'cr-pin', 'cr-location'];\n      var bad = null;\n      required.forEach(function (id) {\n        var el = document.getElementById(id);\n        if (!el.value.trim() && !bad) bad = el;\n      });\n      var mobile = document.getElementById('cr-mobile');\n      if (!bad && !/^[6-9]\\d{9}$/.test(mobile.value.trim())) bad = mobile;\n      var pin = document.getElementById('cr-pin');\n      if (!bad && !/^\\d{6}$/.test(pin.value.trim())) bad = pin;\n      if (bad) {\n        box.className = 'p-4 rounded border-2 border-error bg-error-container text-on-error-container font-body-md text-body-md';\n        box.textContent = bad === mobile\n          ? 'Please enter a valid 10-digit Indian mobile number.'\n          : (bad === pin\n            ? 'Please enter a valid 6-digit PIN code.'\n            : 'Please fill all mandatory (*) fields before submitting.');\n        box.classList.remove('hidden');\n        bad.focus();\n        return;\n      }\n      var id = 'PS-2026-' + String(Math.floor(10000 + Math.random() * 89999));\n      box.className = 'p-4 rounded border border-primary bg-primary-container text-on-primary font-body-md text-body-md';\n      box.innerHTML = '<b>Report submitted. Case ID: ' + id + '</b><br>SMS confirmation sent to ' +\n        mobile.value.trim() + '. District control room will verify within 15 minutes - track it in the Case Ledger below.';\n      box.classList.remove('hidden');\n      form.reset();\n      jumpTo(box);\n    });\n  }\n\n  var locate = document.getElementById('cr-locate');\n  if (locate) {\n    locate.addEventListener('click', function () {\n      var input = document.getElementById('cr-location');\n      if (!navigator.geolocation) { input.value = input.value || 'Location unavailable - enter landmark manually'; return; }\n      locate.textContent = 'Locating...';\n      navigator.geolocation.getCurrentPosition(function (pos) {\n        input.value = pos.coords.latitude.toFixed(5) + ', ' + pos.coords.longitude.toFixed(5);\n        locate.innerHTML = '<span class=\"material-symbols-outlined text-[18px] align--2\">where_to_vote</span> GPS Captured';\n      }, function () {\n        input.value = input.value || '';\n        locate.innerHTML = '<span class=\"material-symbols-outlined text-[18px] align--2\">my_location</span> Use GPS';\n      }, { timeout: 8000 });\n    });\n  }\n})();\n</script>\n\n</body></html>";

const MOBILE_HTML = "<!DOCTYPE html>\n<html class=\"h-full\" lang=\"en\">\n<head>\n<meta charset=\"utf-8\"/>\n<meta content=\"width=device-width, initial-scale=1.0, viewport-fit=cover\" name=\"viewport\"/>\n<title>PashuSahay — Animal Emergency &amp; Welfare Portal</title>\n<link href=\"https://fonts.googleapis.com\" rel=\"preconnect\"/>\n<link crossorigin=\"\" href=\"https://fonts.gstatic.com\" rel=\"preconnect\"/>\n<link href=\"https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700&display=swap\" rel=\"stylesheet\"/>\n<link href=\"https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200\" rel=\"stylesheet\"/>\n<script src=\"https://cdn.tailwindcss.com\"></script>\n<script id=\"tailwind-config\">\ntailwind.config = {\n  darkMode: \"class\",\n  theme: {\n    extend: {\n      colors: {\n        surface: \"#faf6f0\", \"surface-bright\": \"#faf6f0\", background: \"#faf6f0\",\n        \"surface-container-lowest\": \"#ffffff\", \"surface-container-low\": \"#f5f1ea\",\n        \"surface-container\": \"#f0ece4\", \"surface-container-high\": \"#eae6de\",\n        \"surface-container-highest\": \"#e4e0d8\", \"surface-variant\": \"#e4e0d8\",\n        \"on-surface\": \"#23281f\", \"on-surface-variant\": \"#5a6157\", outline: \"#74796e\",\n        \"outline-variant\": \"#c4c8bc\",\n        primary: \"#1f6f4a\", \"primary-container\": \"#3f9d70\", \"primary-fixed\": \"#c8e8d0\",\n        \"primary-fixed-dim\": \"#8ecf9e\", \"on-primary\": \"#ffffff\",\n        \"on-primary-container\": \"#d8f0de\", \"on-primary-fixed\": \"#002110\",\n        secondary: \"#b8663a\", \"secondary-container\": \"#f0e8db\",\n        \"secondary-fixed\": \"#f0e8db\", \"on-secondary\": \"#ffffff\",\n        \"on-secondary-fixed\": \"#1e1a13\",\n        tertiary: \"#8a6a1f\", \"tertiary-fixed\": \"#f8e0a8\", \"on-tertiary-fixed\": \"#221a05\",\n        error: \"#b83230\", \"error-container\": \"#ffdad8\", \"on-error-container\": \"#690005\",\n        ink: \"#0a332a\"\n      },\n      borderRadius: { DEFAULT: \"0.75rem\", lg: \"1.125rem\", xl: \"1.5rem\", full: \"9999px\" },\n      fontFamily: {\n        sans: ['\"Plus Jakarta Sans\"', \"system-ui\", \"sans-serif\"],\n        display: [\"Outfit\", \"system-ui\", \"sans-serif\"]\n      },\n      boxShadow: {\n        soft: \"0 1px 3px rgba(10,51,42,.05), 0 8px 24px -12px rgba(10,51,42,.14)\",\n        lift: \"0 2px 6px rgba(10,51,42,.06), 0 18px 40px -18px rgba(10,51,42,.28)\",\n        glow: \"0 8px 30px -10px rgba(31,111,74,.55)\"\n      },\n      keyframes: {\n        fadeUp: { \"0%\": { opacity: 0, transform: \"translateY(14px)\" }, \"100%\": { opacity: 1, transform: \"translateY(0)\" } },\n        pop: { \"0%\": { transform: \"scale(.94)\", opacity: 0 }, \"100%\": { transform: \"scale(1)\", opacity: 1 } }\n      },\n      animation: {\n        fadeUp: \"fadeUp .5s cubic-bezier(.22,1,.36,1) both\",\n        pop: \"pop .35s cubic-bezier(.22,1,.36,1) both\"\n      }\n    }\n  }\n};\n</script>\n<style>\n@layer base {\n  html, body { width: 100%; margin: 0; padding: 0; min-height: 100%; background: #f2efe9; }\n  body { min-height: max(884px, 100dvh); overscroll-behavior-y: none; -webkit-tap-highlight-color: transparent; font-family: \"Plus Jakarta Sans\", system-ui, sans-serif; overflow: hidden; }\n  .pt-safe { padding-top: env(safe-area-inset-top, 0px); }\n  .pb-safe { padding-bottom: env(safe-area-inset-bottom, 0px); }\n  h1, h2, h3, h4 { font-family: \"Outfit\", system-ui, sans-serif; }\n}\n/* ---- Premium card system ---- */\n.card {\n  background: linear-gradient(180deg, #ffffff 0%, #fdfcf9 100%);\n  border: 1px solid rgba(10,51,42,.08);\n  border-radius: 1.25rem;\n  box-shadow:\n    0 1px 1px rgba(10,51,42,.04),\n    0 6px 16px -8px rgba(10,51,42,.12),\n    0 16px 40px -24px rgba(10,51,42,.22);\n  position: relative;\n  overflow: hidden;\n}\n.card::before {\n  content: \"\";\n  position: absolute;\n  top: 0; left: 1.25rem; right: 1.25rem;\n  height: 1px;\n  background: linear-gradient(90deg, transparent, rgba(31,111,74,.25), transparent);\n}\n.card:active { transform: scale(.995); transition: transform .15s; }\n\n/* Inner containers (info boxes inside cards) */\n.inner-box {\n  background: linear-gradient(135deg, #f7f5f0 0%, #f1efe8 100%);\n  border: 1px solid rgba(10,51,42,.07);\n  border-radius: 0.875rem;\n  box-shadow: inset 0 1px 2px rgba(10,51,42,.04);\n}\n.inner-box-accent {\n  background: linear-gradient(135deg, rgba(31,111,74,.07) 0%, rgba(31,111,74,.03) 100%);\n  border: 1px solid rgba(31,111,74,.16);\n  border-radius: 0.875rem;\n}\n\n.section-title { font-family: \"Outfit\", sans-serif; font-weight: 700; letter-spacing: -.01em; }\n.rise { animation: fadeUp .55s cubic-bezier(.22,1,.36,1) both; }\n.rise:nth-child(2) { animation-delay: .05s; } .rise:nth-child(3) { animation-delay: .1s; }\n.rise:nth-child(4) { animation-delay: .15s; } .rise:nth-child(5) { animation-delay: .2s; }\n.chip-selected { background: linear-gradient(135deg, #1f6f4a, #3f9d70) !important; color: #fff !important; box-shadow: 0 8px 18px -8px rgba(31,111,74,.6); border-color: transparent !important; }\n.chip-selected .check-icon { opacity: 1 !important; }\n.urgency-chip.chip-selected span { color: #fff !important; }\n.urgency-chip.chip-selected .material-symbols-outlined { color: #fff !important; }\n.age-chip.chip-selected { background: linear-gradient(135deg, #1f6f4a, #3f9d70) !important; color: #fff !important; box-shadow: 0 6px 14px -8px rgba(31,111,74,.6); }\n\n/* Form inputs — soft inset style */\ninput[type=\"text\"], textarea {\n  background: linear-gradient(180deg, #f6f4ef 0%, #fbfaf7 100%) !important;\n  border: 1px solid rgba(10,51,42,.1) !important;\n  box-shadow: inset 0 1px 2px rgba(10,51,42,.05) !important;\n  transition: border-color .2s, box-shadow .2s;\n}\ninput[type=\"text\"]:focus, textarea:focus {\n  border-color: #1f6f4a !important;\n  box-shadow: inset 0 1px 2px rgba(10,51,42,.04), 0 0 0 3px rgba(31,111,74,.15) !important;\n}\n\n/* Buttons — tactile */\nbutton, .btn { transition: transform .12s, box-shadow .2s, background-color .2s, color .2s; }\nbutton:active:not(:disabled) { transform: scale(.96); }\n.map-grid {\n  background-color: #e7ede8;\n  background-image: linear-gradient(rgba(31,111,74,.14) 1px, transparent 1px), linear-gradient(90deg, rgba(31,111,74,.14) 1px, transparent 1px);\n  background-size: 26px 26px;\n}\n.map-road { position: absolute; background: rgba(255,255,255,.85); border-radius: 99px; }\n\n/* ============ RESPONSIVE SHELL (all phones + tablets + smart displays) ============ */\n.shell { width: 100%; max-width: 100%; margin-left: auto; margin-right: auto; box-sizing: border-box; }\n\n/* --- Phones (<600px): single column, full width --- */\n@media (max-width: 599px) {\n  main.shell {\n    display: block;\n    height: 100dvh;\n    overflow-y: auto;\n    padding-top: calc(env(safe-area-inset-top, 0px) + 100px);\n    padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 88px);\n  }\n  main.shell > * + * { margin-top: 1rem; }\n}\n/* small phones: tighter gutters */\n@media (max-width: 359px) {\n  main.shell { padding-left: 12px; padding-right: 12px; }\n  .card { border-radius: 1rem; }\n}\n\n/* --- Large phones / phablets (480–599) --- */\n@media (min-width: 480px) and (max-width: 599px) {\n  .shell { max-width: min(96vw, 560px); }\n}\n\n/* --- Tablets UP: auto-fit grid (2 cols on tablet, more on big screens) --- */\n@media (min-width: 600px) {\n  main.shell {\n    display: grid;\n    grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));\n    grid-auto-rows: max-content; /* cards are overflow:hidden -> auto rows collapse; force content height */\n    gap: clamp(0.75rem, 1.6vw, 1rem);\n    align-content: start;\n    align-items: start;\n    padding-top: calc(env(safe-area-inset-top, 0px) + 112px);\n    padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 104px);\n    height: 100dvh;\n    overflow-y: auto;\n  }\n  /* grid gap handles spacing — kill leftover margins so cards never stack */\n  main.shell > * { margin-top: 0 !important; margin-bottom: 0 !important; }\n  .span-full { grid-column: 1 / -1; }\n}\n\n/* --- Tablet widths: fluid content, fills the screen properly --- */\n@media (min-width: 600px) { .shell { max-width: min(96vw, 700px); } }\n@media (min-width: 768px) { .shell { max-width: min(94vw, 820px); } }\n@media (min-width: 820px) { .shell { max-width: min(93vw, 880px); } }\n@media (min-width: 834px) { .shell { max-width: min(92vw, 920px); } }\n@media (min-width: 1024px) { .shell { max-width: min(92vw, 1000px); } }\n@media (min-width: 1180px) { .shell { max-width: min(92vw, 1060px); } }\n@media (min-width: 1280px) { .shell { max-width: min(90vw, 1120px); } }\n@media (min-width: 1440px) { .shell { max-width: min(88vw, 1240px); } }\n\n/* --- Short landscape / smart displays (Nest Hub, Tab landscape): tighter header --- */\n@media (min-width: 600px) and (max-height: 820px) {\n  main.shell {\n    padding-top: calc(env(safe-area-inset-top, 0px) + 96px);\n    padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 80px);\n  }\n}\n\n/* --- Drawer: wider on tablets+ --- */\n@media (min-width: 600px) { #menu-panel { max-width: min(86vw, 400px); } }\n@media (min-width: 1024px) { #menu-panel { max-width: min(50vw, 440px); } }\n\nmain.shell { transition: padding 0.15s ease; }\n.step-panel { animation: fadeUp .35s cubic-bezier(.22,1,.36,1) both; }\nmain [data-page] { animation: fadeUp .4s cubic-bezier(.22,1,.36,1) both; }\n.nav-btn { transition: color .25s, transform .15s; }\n.nav-btn:active { transform: scale(.93); }\n/* Active nav button animation */\n.nav-btn.nav-active { color: #1f6f4a; }\n.nav-btn.nav-active .nav-pill { transform: scale(1); opacity: 1; }\n.nav-btn.nav-active span.relative { font-weight: 800; }\n.nav-btn.nav-active .material-symbols-outlined { animation: navBounce .45s cubic-bezier(.34,1.56,.64,1); }\n.nav-btn.nav-active .nav-fab { transform: scale(1.06); box-shadow: 0 8px 24px -8px rgba(31,111,74,.7); }\n@keyframes navBounce {\n  0% { transform: translateY(0) scale(1); }\n  40% { transform: translateY(-5px) scale(1.18); }\n  100% { transform: translateY(0) scale(1); }\n}\n@keyframes pillPop {\n  0% { transform: scale(.6); opacity: 0; }\n  100% { transform: scale(1); opacity: 1; }\n}\n/* GPS chip compacts on narrow phones so the top bar never overflows */\n@media (max-width: 400px) {\n  #geo-label { display: none; }\n  #geo-status { padding-left: 8px !important; padding-right: 8px !important; }\n}\n</style>\n<style id=\"ai-widget\">#ai-pill{transition:opacity .22s ease,transform .22s ease;}.ai-plain{text-shadow:0 1px 2px #fff,0 0 6px #fff,0 0 12px #fff;}#ai-pill #ai-text{font-size:14px !important;line-height:1.5 !important;font-weight:700 !important;}#ai-pill{max-width:min(580px,calc(100vw - 2.5rem));}#ai-pill.chat-open #ai-text{display:none;}#ai-pill #ai-text{white-space:nowrap;}.ai-w{display:inline-block;opacity:0;animation:aiWordIn .38s ease forwards;}#ai-text{transition:transform .3s ease,opacity .3s ease;}#ai-chat-m{transform-origin:bottom right;transition:opacity .2s ease,transform .2s ease;}#ai-chat-m.ai-hidden{opacity:0;transform:translateY(10px) scale(.98);pointer-events:none;}.ai-bubble-u{background:#0f4a3c;color:#fff;border-radius:6px 6px 2px 6px;padding:8px 12px;max-width:85%;margin-left:auto;font-size:13.5px;line-height:1.5;}.ai-bubble-b{background:#fff;border:1px solid #cfe6dc;border-radius:6px 6px 6px 2px;padding:8px 12px;max-width:85%;font-size:13.5px;line-height:1.5;color:#16211d;}.ai-sw{border-radius:9999px;padding:2px 10px;font-size:11px;font-weight:700;color:#fff;opacity:.7;}.ai-sw.on{background:#fff;color:#0f4a3c;opacity:1;}@keyframes aiWordIn{from{opacity:0;transform:translateX(46px);}to{opacity:1;transform:translateX(0);}}</style><style id=\"ai-compact\">#ai-pill{bottom:calc(80px + env(safe-area-inset-bottom,0px));right:16px;gap:8px;max-width:calc(100vw - 112px);}#ai-pill #ai-avatar{width:40px;height:40px;}#ai-pill #ai-text{font-size:12px !important;}#ai-chat-f,#ai-chat-m{right:16px;bottom:calc(134px + env(safe-area-inset-bottom,0px));width:calc(100vw - 32px);max-width:340px;}#ai-msgs-f,#ai-msgs-m{height:180px;}@media (max-width:359px){#ai-pill #ai-avatar{width:36px;height:36px;}#ai-pill #ai-text{font-size:11px !important;}#ai-chat-f,#ai-chat-m{bottom:calc(126px + env(safe-area-inset-bottom,0px));}#ai-msgs-f,#ai-msgs-m{height:150px;}}@media (min-width:600px){#ai-pill #ai-avatar{width:44px;height:44px;}#ai-pill #ai-text{font-size:13px !important;}#ai-chat-f,#ai-chat-m{max-width:360px;bottom:calc(138px + env(safe-area-inset-bottom,0px));}#ai-msgs-f,#ai-msgs-m{height:200px;}}</style><style id=\"ai-hidefix\">#ai-chat-f{transform-origin:bottom right;transition:opacity .2s ease,transform .2s ease;}#ai-chat-f.ai-hidden{opacity:0;transform:translateY(10px) scale(.98);pointer-events:none;}</style></head>\n<body class=\"bg-[#f2efe9] text-on-surface antialiased\">\n\n<!-- TOP BAR — Landing Page Style -->\n<header class=\"fixed top-0 w-full z-50 pt-safe\">\n  <!-- Micro announcement strip -->\n  <div class=\"bg-ink text-white\">\n    <div class=\"shell mx-auto h-8 px-4 flex items-center justify-between\">\n      <div class=\"flex items-center gap-1.5 overflow-hidden\">\n        <span class=\"material-symbols-outlined text-[13px] text-primary-fixed\">verified</span>\n        <span class=\"text-[10.5px] text-white/70 font-medium tracking-wide truncate\">Govt. Recognized • Free GPS Dispatch 24x7</span>\n      </div>\n      <div class=\"flex items-center text-[10.5px] font-bold shrink-0\">\n        <button class=\"text-white/60 hover:text-white transition-colors\">বাংলা</button>\n        <span class=\"opacity-25 mx-1.5\">|</span>\n        <button class=\"text-primary-fixed\">EN</button>\n        <span class=\"opacity-25 mx-1.5\">|</span>\n        <button class=\"text-white/60 hover:text-white transition-colors\">हिं</button>\n      </div>\n    </div>\n  </div>\n\n  <!-- Glass navbar -->\n  <div class=\"w-full bg-white/80 backdrop-blur-2xl border-b border-ink/[.06] shadow-[0_1px_16px_rgba(10,51,42,.05)]\">\n    <div class=\"shell mx-auto h-14 px-4 flex items-center justify-between\">\n      <!-- Brand -->\n      <a class=\"flex items-center gap-2.5 group\" href=\"#\">\n        <div class=\"w-9 h-9 rounded-xl bg-gradient-to-br from-ink via-[#14584a] to-primary grid place-items-center shadow-glow transition-transform group-hover:scale-105\">\n          <span class=\"material-symbols-outlined text-white text-[19px]\">pets</span>\n        </div>\n        <div class=\"leading-tight\">\n          <div class=\"font-display text-[15.5px] font-extrabold text-ink tracking-tight\">PashuSahay</div>\n          <div class=\"text-[9px] font-bold uppercase tracking-[.16em] text-primary/80\">Animal Welfare Portal</div>\n        </div>\n      </a>\n\n      <!-- Actions -->\n      <div class=\"flex items-center gap-1.5\">\n        <button data-psl-login type=\"button\" class=\"h-9 px-4 rounded-xl bg-primary text-white text-[12px] font-extrabold flex items-center gap-1.5 hover:bg-ink transition-colors shrink-0\" aria-label=\"Login\"><span class=\"material-symbols-outlined text-[17px]\">login</span><span>LOGIN</span></button>\n        <button class=\"relative w-9 h-9 rounded-xl bg-surface-container grid place-items-center text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-all\" id=\"menu-open-btn\" aria-label=\"Open menu\">\n          <span class=\"material-symbols-outlined text-[20px]\">menu</span>\n          <span class=\"absolute top-1.5 right-1.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-secondary text-white text-[9px] font-extrabold grid place-items-center ring-2 ring-white\" id=\"menu-badge\">3</span>\n        </button>\n      </div>\n    </div>\n  </div>\n</header>\n\n<!-- MENU / NOTIFICATION DRAWER -->\n<div class=\"fixed inset-0 z-[60] hidden\" id=\"menu-drawer\">\n  <div class=\"absolute inset-0 bg-ink/50 backdrop-blur-sm opacity-0 transition-opacity duration-300\" id=\"menu-backdrop\"></div>\n  <aside class=\"absolute top-0 right-0 h-full w-[82%] max-w-[340px] bg-[#faf8f4] shadow-2xl translate-x-full transition-transform duration-300 flex flex-col\" id=\"menu-panel\">\n    <!-- Drawer header -->\n    <div class=\"bg-ink text-white p-4 pb-5 pt-safe\">\n      <div class=\"flex items-center justify-between\">\n        <div class=\"flex items-center gap-2\">\n          <span class=\"material-symbols-outlined text-primary-fixed text-[20px]\">widgets</span>\n          <span class=\"font-display font-extrabold text-[15px]\">Menu &amp; Alerts</span>\n        </div>\n        <button class=\"w-8 h-8 rounded-lg bg-white/10 grid place-items-center hover:bg-white/20 transition-colors\" id=\"menu-close-btn\" aria-label=\"Close menu\">\n          <span class=\"material-symbols-outlined text-[18px]\">close</span>\n        </button>\n      </div>\n      <!-- Quick stats -->\n      <div class=\"grid grid-cols-3 gap-2 mt-4\">\n        <div class=\"bg-white/10 rounded-xl p-2 text-center border border-white/10\">\n          <div class=\"font-display font-extrabold text-[16px] text-primary-fixed\">2</div>\n          <div class=\"text-[9px] text-white/60 font-semibold uppercase tracking-wider\">Active</div>\n        </div>\n        <div class=\"bg-white/10 rounded-xl p-2 text-center border border-white/10\">\n          <div class=\"font-display font-extrabold text-[16px] text-primary-fixed\">3</div>\n          <div class=\"text-[9px] text-white/60 font-semibold uppercase tracking-wider\">Units</div>\n        </div>\n        <div class=\"bg-white/10 rounded-xl p-2 text-center border border-white/10\">\n          <div class=\"font-display font-extrabold text-[16px] text-primary-fixed\">14m</div>\n          <div class=\"text-[9px] text-white/60 font-semibold uppercase tracking-wider\">Avg ETA</div>\n        </div>\n      </div>\n    </div>\n\n    <div class=\"flex-1 overflow-y-auto p-4 space-y-5\">\n      <!-- Notifications -->\n      <section>\n        <div class=\"flex items-center justify-between mb-2.5\">\n          <h3 class=\"text-[12px] font-extrabold uppercase tracking-[.1em] text-on-surface-variant flex items-center gap-1.5\">\n            <span class=\"material-symbols-outlined text-[15px] text-secondary\">notifications</span> Notifications\n          </h3>\n          <button class=\"text-[11px] font-bold text-primary hover:underline\" id=\"mark-read-btn\">Mark all read</button>\n        </div>\n        <div class=\"space-y-2\" id=\"notif-list\">\n          <div class=\"notif-item p-2.5 rounded-xl inner-box flex gap-2.5 items-start\">\n            <div class=\"w-8 h-8 rounded-lg bg-primary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-primary\">local_hospital</span></div>\n            <div class=\"min-w-0\">\n              <p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">Unit 04 dispatched for #PS-10482</p>\n              <p class=\"text-[11px] text-on-surface-variant\">Belgharia Vet Van • 2 min ago</p>\n            </div>\n            <span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 dot\"></span>\n          </div>\n          <div class=\"notif-item p-2.5 rounded-xl inner-box flex gap-2.5 items-start\">\n            <div class=\"w-8 h-8 rounded-lg bg-tertiary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-tertiary\">campaign</span></div>\n            <div class=\"min-w-0\">\n              <p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">Monsoon rabies advisory released</p>\n              <p class=\"text-[11px] text-on-surface-variant\">ARD Dept • 1 hr ago</p>\n            </div>\n            <span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 dot\"></span>\n          </div>\n          <div class=\"notif-item p-2.5 rounded-xl inner-box flex gap-2.5 items-start\">\n            <div class=\"w-8 h-8 rounded-lg bg-error-container grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-error\">health_and_safety</span></div>\n            <div class=\"min-w-0\">\n              <p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">Case #PS-10390 shifted to shelter</p>\n              <p class=\"text-[11px] text-on-surface-variant\">State Gaushala • 3 hrs ago</p>\n            </div>\n            <span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 dot\"></span>\n          </div>\n        </div>\n      </section>\n\n      <!-- Quick links -->\n      <section>\n        <h3 class=\"text-[12px] font-extrabold uppercase tracking-[.1em] text-on-surface-variant mb-2.5 flex items-center gap-1.5\">\n          <span class=\"material-symbols-outlined text-[15px] text-primary\">bolt</span> Quick Actions\n        </h3>\n        <div class=\"space-y-1.5\">\n          <button class=\"drawer-link w-full p-3 rounded-xl inner-box flex items-center gap-3 hover:!border-primary/40 hover:shadow-sm transition-all text-left\" data-goto=\"report\">\n            <span class=\"w-8 h-8 rounded-lg bg-primary/10 grid place-items-center\"><span class=\"material-symbols-outlined text-[17px] text-primary\">emergency_share</span></span>\n            <span class=\"flex-1\"><span class=\"block text-[13px] font-bold text-on-surface\">Report an Animal</span><span class=\"block text-[11px] text-on-surface-variant\">5-step emergency form</span></span>\n            <span class=\"material-symbols-outlined text-[17px] text-on-surface-variant/50\">chevron_right</span>\n          </button>\n          <button class=\"drawer-link w-full p-3 rounded-xl inner-box flex items-center gap-3 hover:!border-primary/40 hover:shadow-sm transition-all text-left\" data-goto=\"nearby\">\n            <span class=\"w-8 h-8 rounded-lg bg-secondary/10 grid place-items-center\"><span class=\"material-symbols-outlined text-[17px] text-secondary\">near_me</span></span>\n            <span class=\"flex-1\"><span class=\"block text-[13px] font-bold text-on-surface\">Nearby Clinics &amp; Units</span><span class=\"block text-[11px] text-on-surface-variant\">Live GPS map</span></span>\n            <span class=\"material-symbols-outlined text-[17px] text-on-surface-variant/50\">chevron_right</span>\n          </button>\n          <button class=\"drawer-link w-full p-3 rounded-xl inner-box flex items-center gap-3 hover:!border-primary/40 hover:shadow-sm transition-all text-left\" data-goto=\"cases\">\n            <span class=\"w-8 h-8 rounded-lg bg-tertiary/10 grid place-items-center\"><span class=\"material-symbols-outlined text-[17px] text-tertiary\">assignment</span></span>\n            <span class=\"flex-1\"><span class=\"block text-[13px] font-bold text-on-surface\">Track My Cases</span><span class=\"block text-[11px] text-on-surface-variant\">2 active reports</span></span>\n            <span class=\"material-symbols-outlined text-[17px] text-on-surface-variant/50\">chevron_right</span>\n          </button>\n        </div>\n      </section>\n\n      <!-- Settings -->\n      <section>\n        <h3 class=\"text-[12px] font-extrabold uppercase tracking-[.1em] text-on-surface-variant mb-2.5 flex items-center gap-1.5\">\n          <span class=\"material-symbols-outlined text-[15px] text-primary\">settings</span> Preferences\n        </h3>\n        <div class=\"inner-box p-3 space-y-3\">\n          <div class=\"flex items-center justify-between\">\n            <span class=\"text-[13px] font-semibold text-on-surface\">Text Size</span>\n            <div class=\"flex items-center gap-1.5\">\n              <button class=\"w-8 h-8 rounded-lg bg-surface-container text-on-surface text-[12px] font-bold hover:bg-primary hover:text-white transition-colors\" title=\"Default\">A</button>\n              <button class=\"w-8 h-8 rounded-lg bg-surface-container text-on-surface text-[14px] font-bold hover:bg-primary hover:text-white transition-colors\" title=\"Large\">A+</button>\n              <button class=\"w-8 h-8 rounded-lg bg-surface-container text-on-surface text-[16px] font-bold hover:bg-primary hover:text-white transition-colors\" title=\"Extra large\">A++</button>\n            </div>\n          </div>\n          <div class=\"flex items-center justify-between pt-1 border-t border-ink/5\">\n            <span class=\"text-[13px] font-semibold text-on-surface\">Offline Mode</span>\n            <button class=\"w-10 h-6 rounded-full bg-primary relative transition-colors\" id=\"offline-toggle\" aria-label=\"Toggle offline mode\">\n              <span class=\"absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform translate-x-4\" id=\"offline-knob\"></span>\n            </button>\n          </div>\n        </div>\n      </section>\n    </div>\n\n    <!-- Drawer footer -->\n    <div class=\"p-4 pt-3 border-t border-ink/[.07] bg-white pb-safe\">\n      <a class=\"w-full h-11 rounded-xl bg-secondary text-white font-extrabold text-[13.5px] flex items-center justify-center gap-2 shadow-lg active:scale-[.98] transition-transform\" href=\"tel:1962\">\n        <span class=\"material-symbols-outlined text-[18px]\">emergency</span>\n        Emergency Call — 1962\n      </a>\n      <p class=\"text-[10px] text-on-surface-variant text-center mt-2\">© 2026 PashuSahay • Animal Welfare Board of India</p>\n    </div>\n  </aside>\n</div>\n\n<main class=\"shell mx-auto px-4 pt-[100px] pb-24 space-y-4 h-[100dvh] overflow-y-auto overscroll-contain\">\n\n  <!-- 1. OFFLINE / WEAK NETWORK BANNER -->\n  <div class=\"card p-3.5 relative overflow-hidden rise span-full\" data-page=\"home\" id=\"offline-banner\">\n    <div class=\"absolute inset-0 bg-gradient-to-r from-tertiary-fixed/60 to-transparent pointer-events-none\"></div>\n    <div class=\"relative flex items-start gap-3\">\n      <div class=\"w-9 h-9 rounded-xl bg-tertiary/15 grid place-items-center shrink-0\">\n        <span class=\"material-symbols-outlined text-[19px] text-tertiary\">wifi_off</span>\n      </div>\n      <div class=\"flex-1 min-w-0\">\n        <div class=\"flex items-center justify-between gap-2\">\n          <p class=\"font-bold text-[13px] text-tertiary\">Weak network connectivity</p>\n          <button aria-label=\"Dismiss\" class=\"w-7 h-7 rounded-lg grid place-items-center text-tertiary/60 hover:text-tertiary hover:bg-tertiary/10 transition-colors\" id=\"dismiss-banner-btn\">\n            <span class=\"material-symbols-outlined text-[16px]\">close</span>\n          </button>\n        </div>\n        <p class=\"text-[12px] text-on-surface-variant leading-snug mt-0.5\">Reports are cached offline and auto-sync when signal stabilizes.</p>\n        <div class=\"mt-2.5 flex items-center gap-2\">\n          <button class=\"px-3 py-1.5 rounded-lg bg-tertiary text-white text-[12px] font-bold inline-flex items-center gap-1 active:scale-95 transition-transform\" id=\"retry-btn\">\n            <span class=\"material-symbols-outlined text-[14px]\">refresh</span><span>Retry</span>\n          </button>\n          <span class=\"text-[11px] font-semibold text-tertiary bg-white/70 px-2 py-1.5 rounded-lg border border-tertiary/20\">\n            Cached: <strong id=\"cached-count\">0</strong>\n          </span>\n        </div>\n      </div>\n    </div>\n  </div>\n\n  <!-- 2. LOCATION + IMPACT STATS -->\n  <div class=\"card p-3.5 rise\" data-page=\"home\">\n    <div class=\"flex items-center justify-between\">\n      <div class=\"flex items-center gap-3 min-w-0\">\n        <div class=\"w-10 h-10 rounded-xl bg-primary/10 grid place-items-center shrink-0\">\n          <span class=\"material-symbols-outlined text-primary text-[20px]\">location_on</span>\n        </div>\n        <div class=\"min-w-0\">\n          <div class=\"flex items-center gap-1.5\">\n            <span class=\"text-[10px] uppercase tracking-[.12em] font-extrabold text-on-surface-variant\">Active District</span>\n            <span class=\"w-1.5 h-1.5 rounded-full bg-primary animate-pulse\"></span>\n          </div>\n          <p class=\"font-display font-bold text-[15px] text-on-surface truncate\">Kolkata, West Bengal</p>\n        </div>\n      </div>\n      <button class=\"px-3.5 py-2 bg-surface-container text-primary text-[12px] font-bold rounded-xl hover:bg-primary hover:text-white transition-colors shrink-0\">Change</button>\n    </div>\n    <!-- Impact mini-stats -->\n    <div class=\"grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-ink/[.07]\">\n      <div class=\"text-center\">\n        <div class=\"font-display font-extrabold text-[17px] text-primary leading-none\" data-count=\"12480\">0</div>\n        <div class=\"text-[9.5px] font-bold uppercase tracking-wider text-on-surface-variant mt-1\">Rescued</div>\n      </div>\n      <div class=\"text-center border-x border-ink/[.07]\">\n        <div class=\"font-display font-extrabold text-[17px] text-secondary leading-none\">14<span class=\"text-[11px] font-bold\">m</span></div>\n        <div class=\"text-[9.5px] font-bold uppercase tracking-wider text-on-surface-variant mt-1\">Avg ETA</div>\n      </div>\n      <div class=\"text-center\">\n        <div class=\"font-display font-extrabold text-[17px] text-tertiary leading-none\">98<span class=\"text-[11px] font-bold\">%</span></div>\n        <div class=\"text-[9.5px] font-bold uppercase tracking-wider text-on-surface-variant mt-1\">Resolved</div>\n      </div>\n    </div>\n  </div>\n\n  <!-- 3. EMERGENCY HERO -->\n  <!-- Hero image + content split on tablet -->\n  <div class=\"rounded-2xl overflow-hidden shadow-lift relative rise span-full\" data-page=\"home\" style=\"background: linear-gradient(145deg,#0a332a 0%,#14584a 55%,#1f6f4a 100%)\">\n    <div class=\"absolute -top-16 -right-16 w-52 h-52 rounded-full bg-primary-fixed/10 blur-2xl\"></div>\n    <div class=\"absolute bottom-0 -left-10 w-40 h-40 rounded-full bg-secondary/20 blur-2xl\"></div>\n    <div class=\"relative z-10 p-5 text-white space-y-3.5\">\n      <div class=\"flex items-center justify-between\">\n        <span class=\"inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/10\">\n          <span class=\"w-1.5 h-1.5 rounded-full bg-primary-fixed animate-ping\"></span>\n          <span class=\"text-[10px] tracking-[.12em] uppercase font-bold text-primary-fixed\">Dispatch Ready</span>\n        </span>\n        <span class=\"text-[11px] font-semibold text-white/60\">Toll-Free 24x7</span>\n      </div>\n      <div>\n        <h1 class=\"font-display text-[26px] leading-[1.15] font-extrabold tracking-tight\">Animal in distress or critically injured?</h1>\n        <p class=\"text-[13px] text-white/70 mt-1.5 leading-relaxed\">Instant GPS dispatch to the nearest veterinary ambulance &amp; civic rescue teams.</p>\n      </div>\n      <div class=\"flex flex-wrap gap-1.5\">\n        <span class=\"text-[11px] px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 font-semibold\">Road Trauma</span>\n        <span class=\"text-[11px] px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 font-semibold\">Downer Cattle</span>\n        <span class=\"text-[11px] px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 font-semibold\">Maggot Wound</span>\n        <span class=\"text-[11px] px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 font-semibold\">Abandoned Pup</span>\n      </div>\n      <!-- Live pulse strip -->\n      <div class=\"flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/20 border border-white/[.07] backdrop-blur-sm\">\n        <span class=\"flex gap-1 items-end h-4\">\n          <span class=\"w-1 rounded-full bg-primary-fixed/80 animate-pulse\" style=\"height:40%\"></span>\n          <span class=\"w-1 rounded-full bg-primary-fixed/80 animate-pulse\" style=\"height:75%; animation-delay:.15s\"></span>\n          <span class=\"w-1 rounded-full bg-primary-fixed/80 animate-pulse\" style=\"height:100%; animation-delay:.3s\"></span>\n          <span class=\"w-1 rounded-full bg-primary-fixed/80 animate-pulse\" style=\"height:60%; animation-delay:.45s\"></span>\n        </span>\n        <span class=\"text-[11px] text-white/70 font-semibold\"><strong class=\"text-primary-fixed\">3 units</strong> currently active in your zone</span>\n      </div>\n      <div class=\"flex flex-col gap-2.5 pt-1\">\n        <button class=\"w-full h-13 min-h-[52px] bg-white text-ink font-display font-extrabold text-[15px] rounded-xl shadow-lg flex items-center justify-center gap-2 active:scale-[.98] transition-transform\" id=\"open-report-hero-btn\">\n          <span class=\"material-symbols-outlined text-[22px] text-secondary\">crisis_alert</span>\n          <span>REPORT AN ANIMAL NOW</span>\n        </button>\n        <a class=\"w-full h-12 bg-white/10 hover:bg-white/15 border border-white/10 text-white font-semibold text-[13px] rounded-xl flex items-center justify-center gap-2 transition-colors\" href=\"tel:1962\">\n          <span class=\"material-symbols-outlined text-[18px] text-primary-fixed\">call</span>\n          <span>Livestock &amp; Stray SOS: <strong>1962</strong></span>\n        </a>\n      </div>\n    </div>\n  </div>\n\n  <!-- 4. QUICK SERVICES -->\n  <div class=\"space-y-2.5 rise span-full\" data-page=\"home\">\n    <div class=\"flex items-center justify-between px-0.5\">\n      <h2 class=\"section-title text-[16px] text-on-surface\">Quick Services</h2>\n      <button class=\"text-[11px] font-bold text-primary hover:underline flex items-center gap-0.5\" id=\"view-all-services\">View all <span class=\"material-symbols-outlined text-[13px]\">chevron_right</span></button>\n    </div>\n    <div class=\"flex gap-2.5 overflow-x-auto -mx-4 px-4 pb-1 snap-x\">\n      <button class=\"card p-3 min-w-[96px] min-h-[92px] flex flex-col items-center justify-center gap-2 shrink-0 snap-start active:scale-95 transition-transform relative overflow-hidden\" id=\"quick-svc-report\">\n        <span class=\"absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-primary to-primary-container\"></span>\n        <div class=\"w-11 h-11 rounded-2xl bg-gradient-to-br from-primary to-primary-container grid place-items-center shadow-glow\">\n          <span class=\"material-symbols-outlined text-white text-[20px]\">add_a_photo</span>\n        </div>\n        <span class=\"text-[11px] font-bold text-on-surface\">New Report</span>\n        <span class=\"text-[9px] font-extrabold text-white bg-secondary px-1.5 py-0.5 rounded-full absolute top-1.5 right-1.5\">NEW</span>\n      </button>\n      <button class=\"card p-3 min-w-[96px] min-h-[92px] flex flex-col items-center justify-center gap-2 shrink-0 snap-start active:scale-95 transition-transform\" id=\"quick-svc-cases\">\n        <div class=\"w-11 h-11 rounded-2xl bg-secondary/10 grid place-items-center relative\">\n          <span class=\"material-symbols-outlined text-secondary text-[20px]\">timeline</span>\n                  </div>\n        <span class=\"text-[11px] font-bold text-on-surface\">Track Cases</span>\n      </button>\n      <button class=\"card p-3 min-w-[96px] min-h-[92px] flex flex-col items-center justify-center gap-2 shrink-0 snap-start active:scale-95 transition-transform\" data-goto=\"nearby\">\n        <div class=\"w-11 h-11 rounded-2xl bg-primary/10 grid place-items-center\">\n          <span class=\"material-symbols-outlined text-primary text-[20px]\">local_hospital</span>\n        </div>\n        <span class=\"text-[11px] font-bold text-on-surface\">Vet Clinics</span>\n      </button>\n      <button class=\"card p-3 min-w-[96px] min-h-[92px] flex flex-col items-center justify-center gap-2 shrink-0 snap-start active:scale-95 transition-transform\" data-goto=\"nearby\">\n        <div class=\"w-11 h-11 rounded-2xl bg-tertiary/10 grid place-items-center\">\n          <span class=\"material-symbols-outlined text-tertiary text-[20px]\">fence</span>\n        </div>\n        <span class=\"text-[11px] font-bold text-on-surface\">Gaushalas</span>\n      </button>\n      <button class=\"card p-3 min-w-[96px] min-h-[92px] flex flex-col items-center justify-center gap-2 shrink-0 snap-start active:scale-95 transition-transform\">\n        <div class=\"w-11 h-11 rounded-2xl bg-error-container grid place-items-center\">\n          <span class=\"material-symbols-outlined text-error text-[20px]\">vaccines</span>\n        </div>\n        <span class=\"text-[11px] font-bold text-on-surface\">Anti-Rabies</span>\n      </button>\n    </div>\n  </div>\n\n  <!-- 4b. EMERGENCY TIPS ROTATOR -->\n  <div class=\"card p-3.5 rise flex items-start gap-3\" data-page=\"home\">\n    <div class=\"w-9 h-9 rounded-xl bg-tertiary/12 grid place-items-center shrink-0\">\n      <span class=\"material-symbols-outlined text-tertiary text-[19px]\">lightbulb</span>\n    </div>\n    <div class=\"flex-1 min-w-0\">\n      <p class=\"text-[10px] font-extrabold uppercase tracking-[.12em] text-tertiary\">First Aid Tip of the Day</p>\n      <p class=\"text-[12.5px] text-on-surface-variant leading-snug mt-0.5\" id=\"tip-text\">Never move a spinal-injured animal without a stretcher — stabilize the neck and call 1962.</p>\n    </div>\n    <button class=\"w-7 h-7 rounded-lg bg-surface-container grid place-items-center text-on-surface-variant hover:text-primary transition-colors shrink-0\" id=\"next-tip-btn\" aria-label=\"Next tip\">\n      <span class=\"material-symbols-outlined text-[16px]\">refresh</span>\n    </button>\n  </div>\n\n  <!-- 5. REPORT WORKFLOW -->\n  <div class=\"space-y-3 rise span-full\" data-page=\"report\">\n    <!-- Report page header -->\n    <div class=\"rounded-2xl overflow-hidden shadow-lift relative\" style=\"background: linear-gradient(135deg,#0a332a 0%,#14584a 60%,#1f6f4a 100%)\">\n      <div class=\"absolute -top-12 -right-12 w-40 h-40 rounded-full bg-primary-fixed/10 blur-2xl\"></div>\n      <div class=\"relative z-10 p-4 text-white flex items-start gap-3\">\n        <div class=\"w-11 h-11 rounded-2xl bg-white/12 border border-white/15 grid place-items-center shrink-0 backdrop-blur-md\">\n          <span class=\"material-symbols-outlined text-[22px] text-primary-fixed\">emergency_share</span>\n        </div>\n        <div class=\"min-w-0\">\n          <h2 class=\"font-display font-extrabold text-[17px] leading-tight\">Report an Animal Emergency</h2>\n          <p class=\"text-[12px] text-white/70 mt-0.5\">5 quick steps • Takes under 2 minutes</p>\n        </div>\n        <div class=\"ml-auto flex flex-col items-end gap-1.5 shrink-0\">\n          <span class=\"text-[10px] font-extrabold px-2 py-1 rounded-lg bg-secondary text-white\">LIVE</span>\n          <a href=\"tel:1962\" class=\"text-[10px] font-extrabold px-2 py-1 rounded-lg bg-white/15 border border-white/25 text-white flex items-center gap-1 backdrop-blur-md hover:bg-white/25 transition-colors\"><span class=\"material-symbols-outlined text-[13px]\">call</span>1962</a>\n        </div>\n      </div>\n      <!-- Step dots -->\n      <div class=\"relative z-10 px-4 pb-4\" id=\"step-dots\">\n        <div class=\"flex items-center gap-1.5\">\n          <span class=\"step-dot h-1.5 flex-1 rounded-full bg-white/25 transition-all duration-500 bg-white\"></span>\n          <span class=\"step-dot h-1.5 flex-1 rounded-full bg-white/25 transition-all duration-500\"></span>\n          <span class=\"step-dot h-1.5 flex-1 rounded-full bg-white/25 transition-all duration-500\"></span>\n          <span class=\"step-dot h-1.5 flex-1 rounded-full bg-white/25 transition-all duration-500\"></span>\n          <span class=\"step-dot h-1.5 flex-1 rounded-full bg-white/25 transition-all duration-500\"></span>\n        </div>\n        <div class=\"flex gap-1.5 mt-1.5 text-[8.5px] font-extrabold uppercase tracking-wider text-white/45\" id=\"step-labels\">\n          <span class=\"flex-1 text-center transition-colors text-white\">Photo</span>\n          <span class=\"flex-1 text-center transition-colors\">Animal</span>\n          <span class=\"flex-1 text-center transition-colors\">Condition</span>\n          <span class=\"flex-1 text-center transition-colors\">Location</span>\n          <span class=\"flex-1 text-center transition-colors\">Confirm</span>\n        </div>\n      </div>\n    </div>\n\n    <div class=\"card p-4\" id=\"report-workflow-card\">\n    <div class=\"flex items-center justify-between\">\n      <div class=\"flex items-center gap-2\">\n        <span class=\"w-2.5 h-2.5 rounded-full bg-secondary\"></span>\n        <h2 class=\"font-display font-bold text-[17px] text-on-surface\">Emergency Intake Form</h2>\n      </div>\n      <span class=\"text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-primary/10 text-primary\" id=\"step-badge\">Step 1 of 5</span>\n    </div>\n    <div class=\"w-full bg-surface-container rounded-full h-2 my-3 overflow-hidden\">\n      <div class=\"h-full rounded-full transition-all duration-500 ease-out\" id=\"form-progress-bar\" style=\"width:20%; background: linear-gradient(90deg,#1f6f4a,#3f9d70)\"></div>\n    </div>\n\n    <form class=\"space-y-4\" id=\"emergency-report-form\" onsubmit=\"return false;\">\n      <!-- STEP 1 -->\n      <div class=\"step-panel space-y-3\" id=\"step-1-content\">\n        <label class=\"block text-[13px] font-extrabold text-on-surface\">Step 1 — Visual Evidence</label>\n        <label class=\"relative w-full h-44 rounded-2xl overflow-hidden cursor-pointer group bg-surface-container block\" for=\"evidence-input\">\n          <input class=\"hidden\" id=\"evidence-input\" type=\"file\" accept=\"image/*\" capture=\"environment\" multiple />\n          <img class=\"w-full h-full object-cover\" id=\"preview-image\" alt=\"Field documentation\" src=\"https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=800&amp;h=500&amp;fit=crop\"/>\n          <div class=\"absolute inset-0 bg-ink/45 group-hover:bg-ink/35 backdrop-blur-[2px] transition-colors flex flex-col items-center justify-center text-white text-center px-4\">\n            <div class=\"w-12 h-12 rounded-2xl bg-white/15 border border-white/25 grid place-items-center mb-2 backdrop-blur-md\">\n              <span class=\"material-symbols-outlined text-[24px]\">photo_camera</span>\n            </div>\n            <p class=\"font-display font-bold text-[15px]\" id=\"capture-title\">Capture Photo from Street</p>\n            <p class=\"text-[12px] opacity-80\" id=\"capture-sub\">Auto-attaches device geo-coordinates</p>\n          </div>\n        </label>\n        <div class=\"flex items-center justify-between text-[12px] px-1\">\n          <span class=\"flex items-center gap-1 font-semibold text-on-surface-variant\"><span class=\"material-symbols-outlined text-[15px] text-primary\">verified</span> EXIF Geo-tag enabled</span>\n          <span class=\"font-bold text-secondary\" id=\"photo-count\">0/3 photos</span>\n        </div>\n        <!-- First-aid safety guide -->\n        <details class=\"inner-box overflow-hidden group\" open>\n          <summary class=\"flex items-center gap-2 p-3 cursor-pointer select-none list-none\">\n            <span class=\"w-7 h-7 rounded-lg bg-tertiary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-tertiary\">health_and_safety</span></span>\n            <span class=\"text-[13px] font-extrabold text-on-surface flex-1\">While the team arrives</span>\n            <span class=\"material-symbols-outlined text-[18px] text-on-surface-variant transition-transform group-open:rotate-180\">expand_more</span>\n          </summary>\n          <div class=\"px-3 pb-3 space-y-2 text-[12px] text-on-surface-variant\">\n            <p class=\"flex gap-2\"><span class=\"material-symbols-outlined text-[15px] text-primary shrink-0\">do_not_disturb_on</span> Do not feed, force water or move a downer animal &mdash; keep it still and shaded.</p>\n            <p class=\"flex gap-2\"><span class=\"material-symbols-outlined text-[15px] text-primary shrink-0\">front_hand</span> Use a cloth/glove while touching wounds; wash hands after contact.</p>\n            <p class=\"flex gap-2\"><span class=\"material-symbols-outlined text-[15px] text-primary shrink-0\">visibility</span> Stay visible &mdash; keep traffic cones, a torch or hazard lights on for night rescues.</p>\n            <p class=\"flex gap-2\"><span class=\"material-symbols-outlined text-[15px] text-secondary shrink-0\">campaign</span> Any traffic blockage on this stretch? Inform the nearest traffic police at once.</p>\n          </div>\n        </details>\n      </div>\n\n      <!-- STEP 2 -->\n      <div class=\"step-panel hidden space-y-2.5\" id=\"step-2-content\">\n        <label class=\"block text-[13px] font-extrabold text-on-surface\">Step 2 — What animal is in distress?</label>\n        <div class=\"grid grid-cols-2 gap-2\" id=\"species-grid\">\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Dog (Indie / Pet)\" type=\"button\"><span>🐕 Dog</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Cow / Bull / Calf\" type=\"button\"><span>🐄 Cow / Calf</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Cat / Kitten\" type=\"button\"><span>🐈 Cat / Kitten</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Goat / Sheep\" type=\"button\"><span>🐐 Goat / Sheep</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Buffalo\" type=\"button\"><span>🐃 Buffalo</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Bird / Wildlife\" type=\"button\"><span>🕊️ Bird / Wildlife</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n          <button class=\"species-chip p-3 rounded-xl bg-surface-container text-left flex items-center justify-between text-[13px] font-bold transition-all\" data-species=\"Other / Not sure\" type=\"button\"><span>❓ Other</span><span class=\"material-symbols-outlined text-[18px] opacity-0 check-icon\">check_circle</span></button>\n        </div>\n        <!-- Animals affected -->\n        <div class=\"inner-box flex items-center justify-between p-3\">\n          <div class=\"flex items-center gap-2\">\n            <span class=\"w-8 h-8 rounded-lg bg-primary/10 grid place-items-center\"><span class=\"material-symbols-outlined text-[16px] text-primary\">groups</span></span>\n            <div>\n              <p class=\"text-[13px] font-extrabold text-on-surface leading-none\">Animals affected</p>\n              <p class=\"text-[10.5px] text-on-surface-variant mt-0.5\">How many need rescue?</p>\n            </div>\n          </div>\n          <div class=\"flex items-center gap-1.5\">\n            <button class=\"w-8 h-8 rounded-lg bg-surface-container grid place-items-center active:scale-90 transition-transform\" id=\"animal-minus\" type=\"button\" aria-label=\"decrease\"><span class=\"material-symbols-outlined text-[16px]\">remove</span></button>\n            <span class=\"w-7 text-center font-display font-extrabold text-[16px] text-on-surface\" id=\"animal-count\">1</span>\n            <button class=\"w-8 h-8 rounded-lg bg-surface-container grid place-items-center active:scale-90 transition-transform\" id=\"animal-plus\" type=\"button\" aria-label=\"increase\"><span class=\"material-symbols-outlined text-[16px]\">add</span></button>\n          </div>\n        </div>\n        <!-- Age / size -->\n        <div>\n          <p class=\"text-[12px] font-bold text-on-surface-variant mb-1.5\">Approx. age / size <span class=\"font-normal\">(optional)</span></p>\n          <div class=\"flex gap-2\" id=\"age-row\">\n            <button class=\"age-chip flex-1 py-2 rounded-xl bg-surface-container text-[12px] font-bold text-on-surface transition-all\" data-age=\"Neonate\" type=\"button\">Neonate</button>\n            <button class=\"age-chip flex-1 py-2 rounded-xl bg-surface-container text-[12px] font-bold text-on-surface transition-all\" data-age=\"Young\" type=\"button\">Young</button>\n            <button class=\"age-chip flex-1 py-2 rounded-xl bg-surface-container text-[12px] font-bold text-on-surface transition-all\" data-age=\"Adult\" type=\"button\">Adult</button>\n            <button class=\"age-chip flex-1 py-2 rounded-xl bg-surface-container text-[12px] font-bold text-on-surface transition-all\" data-age=\"Senior\" type=\"button\">Senior</button>\n          </div>\n        </div>\n      </div>\n\n      <!-- STEP 3 -->\n      <div class=\"step-panel hidden space-y-2.5\" id=\"step-3-content\">\n        <label class=\"block text-[13px] font-extrabold text-on-surface\">Step 3 — Observable condition</label>\n        <div class=\"flex flex-col gap-2\" id=\"condition-list\">\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Severe Bleeding / Open Fracture</span>\n            <input checked class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"bleeding\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Vehicle Hit &amp; Run (Trauma)</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"hit_and_run\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Downer Cattle (Unable to rise)</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"downer_cow\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Deep Maggot Wound / Infection</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"maggot\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Poisoning / Toxin</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"poisoning\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Burns / Scalds</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"burns\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Entangled in Net / Wire / Rope</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"entangled\"/>\n          </label>\n          <label class=\"inner-box flex items-center justify-between p-3.5 cursor-pointer select-none border-2 border-transparent has-[:checked]:!border-primary has-[:checked]:!bg-primary/5 transition-all\">\n            <span class=\"text-[14px] font-semibold text-on-surface\">Dog Bite / Animal Fight</span>\n            <input class=\"w-4 h-4 accent-primary\" name=\"condition\" type=\"radio\" value=\"fight\"/>\n          </label>\n        </div>\n        <!-- Urgency / response priority -->\n        <label class=\"block text-[13px] font-extrabold text-on-surface pt-1\">How urgent is the response?</label>\n        <div class=\"grid grid-cols-3 gap-2\" id=\"urgency-row\">\n          <button class=\"urgency-chip p-2.5 rounded-xl bg-surface-container text-center border-2 border-transparent transition-all\" data-urgency=\"Critical\" data-eta=\"8\" data-tone=\"error\" type=\"button\">\n            <span class=\"material-symbols-outlined text-[18px] block mx-auto text-error\">emergency</span>\n            <span class=\"text-[11.5px] font-extrabold block mt-0.5 text-on-surface\">Critical</span>\n            <span class=\"text-[9.5px] block text-on-surface-variant\">ETA ~8 min</span>\n          </button>\n          <button class=\"urgency-chip p-2.5 rounded-xl bg-surface-container text-center border-2 border-transparent transition-all chip-selected\" data-urgency=\"High\" data-eta=\"14\" data-tone=\"secondary\" type=\"button\">\n            <span class=\"material-symbols-outlined text-[18px] block mx-auto text-secondary\">bolt</span>\n            <span class=\"text-[11.5px] font-extrabold block mt-0.5 text-on-surface\">High</span>\n            <span class=\"text-[9.5px] block text-on-surface-variant\">ETA ~14 min</span>\n          </button>\n          <button class=\"urgency-chip p-2.5 rounded-xl bg-surface-container text-center border-2 border-transparent transition-all\" data-urgency=\"Routine\" data-eta=\"45\" data-tone=\"primary\" type=\"button\">\n            <span class=\"material-symbols-outlined text-[18px] block mx-auto text-primary\">schedule</span>\n            <span class=\"text-[11.5px] font-extrabold block mt-0.5 text-on-surface\">Routine</span>\n            <span class=\"text-[9.5px] block text-on-surface-variant\">ETA ~45 min</span>\n          </button>\n        </div>\n        <p class=\"text-[11px] text-on-surface-variant px-1 -mt-1\" id=\"urgency-hint\">High priority &mdash; nearest unit is dispatched immediately with live tracking.</p>\n      </div>\n\n      <!-- STEP 4 -->\n      <div class=\"step-panel hidden space-y-2.5\" id=\"step-4-content\">\n        <label class=\"block text-[13px] font-extrabold text-on-surface\">Step 4 — Pinpoint location</label>\n        <div class=\"w-full h-36 rounded-2xl relative overflow-hidden map-grid\">\n          <div class=\"map-road h-2 w-[140%] -left-[10%] top-[38%] -rotate-6\"></div>\n          <div class=\"map-road w-2 h-[140%] -top-[10%] left-[62%] rotate-3\"></div>\n          <div class=\"absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full\">\n            <span class=\"material-symbols-outlined text-secondary text-[34px] drop-shadow-lg animate-bounce\">location_on</span>\n          </div>\n          <div class=\"absolute bottom-2 inset-x-2 bg-white/90 backdrop-blur px-3 py-2 rounded-xl text-center shadow-lift\">\n            <div class=\"flex items-center justify-center gap-1 text-primary font-extrabold text-[12px]\">\n              <span class=\"material-symbols-outlined text-[15px]\">near_me</span><span>GPS accurate to ±4m</span>\n            </div>\n            <p class=\"text-[11px] text-on-surface-variant mt-0.5\">22.5997° N, 88.3697° E • Shyambazar Tram Depot</p>\n          </div>\n        </div>\n        <div class=\"space-y-1.5\">\n          <label class=\"text-[12px] font-bold text-on-surface-variant\" for=\"landmark-input\">Nearby landmark / shop sign</label>\n          <input class=\"w-full h-11 px-3.5 bg-surface-container rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary border border-transparent\" id=\"landmark-input\" placeholder=\"e.g. Opposite Roy Medical Store\" type=\"text\" value=\"Opposite Roy Sweets, Bidhan Sarani\"/>\n        </div>\n        <button class=\"w-full h-10 rounded-xl bg-primary/10 text-primary text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 border border-primary/20 active:scale-[.99] transition-transform\" id=\"refresh-gps-btn\" type=\"button\">\n          <span class=\"material-symbols-outlined text-[16px]\" id=\"refresh-gps-icon\">my_location</span> Re-capture exact GPS\n        </button>\n        <!-- Emergency quick-dial -->\n        <div>\n          <p class=\"text-[12px] font-bold text-on-surface-variant mb-1.5\">Situation getting critical? Call directly</p>\n          <div class=\"grid grid-cols-3 gap-2\">\n            <a href=\"tel:1962\" class=\"h-11 rounded-xl bg-primary text-white text-[11.5px] font-extrabold inline-flex flex-col items-center justify-center leading-tight active:scale-[.98] transition-transform\">\n              <span class=\"flex items-center gap-1\"><span class=\"material-symbols-outlined text-[14px]\">call</span>1962</span>\n              <span class=\"text-[9px] font-semibold opacity-80\">Animal Helpline</span>\n            </a>\n            <a href=\"tel:100\" class=\"h-11 rounded-xl bg-surface-container border border-ink/10 text-on-surface text-[11.5px] font-extrabold inline-flex flex-col items-center justify-center leading-tight active:scale-[.98] transition-transform\">\n              <span class=\"flex items-center gap-1\"><span class=\"material-symbols-outlined text-[14px]\">local_police</span>100</span>\n              <span class=\"text-[9px] font-semibold text-on-surface-variant\">Police</span>\n            </a>\n            <a href=\"tel:108\" class=\"h-11 rounded-xl bg-surface-container border border-ink/10 text-on-surface text-[11.5px] font-extrabold inline-flex flex-col items-center justify-center leading-tight active:scale-[.98] transition-transform\">\n              <span class=\"flex items-center gap-1\"><span class=\"material-symbols-outlined text-[14px]\">ambulance</span>108</span>\n\n            </a>\n          </div>\n        </div>\n      </div>\n\n      <!-- STEP 5 -->\n      <div class=\"step-panel hidden space-y-3\" id=\"step-5-content\">\n        <label class=\"block text-[13px] font-extrabold text-on-surface\">Step 5 — Dispatch confirmation</label>\n        <div class=\"inner-box p-3.5 space-y-2 text-[13px]\">\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Identified:</span><strong id=\"summary-species\">Dog (Indie / Pet)</strong></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Condition:</span><strong class=\"text-secondary\" id=\"summary-condition\">Severe Bleeding / Open Fracture</strong></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Priority:</span><strong class=\"text-secondary\" id=\"summary-urgency\">High</strong></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Animals:</span><strong id=\"summary-animals\">1 (Dog)</strong></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Age / size:</span><strong id=\"summary-age\">Not specified</strong></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Evidence:</span><strong id=\"summary-photos\">0/3 photos</strong></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Pin drop:</span><span class=\"font-bold\" id=\"summary-landmark\">Opposite Roy Sweets, Bidhan Sarani</span></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">Nearest unit:</span><span class=\"text-primary font-bold\">Belgharia Civic Vet Van (1.4 km)</span></div>\n          <div class=\"flex justify-between\"><span class=\"text-on-surface-variant\">ETA promise:</span><span class=\"font-extrabold\" id=\"summary-eta\" style=\"color:#1f6f4a\">&#8776; 14 min</span></div>\n        </div>\n        <!-- What happens next -->\n        <div class=\"rounded-xl border border-primary/15 bg-primary/[.04] p-3\">\n          <p class=\"text-[11px] font-extrabold uppercase tracking-wider text-primary mb-2 flex items-center gap-1.5\">\n            <span class=\"material-symbols-outlined text-[14px]\">route</span> What happens after you submit\n          </p>\n          <ol class=\"space-y-2\">\n            <li class=\"flex gap-2.5 items-start\">\n              <span class=\"w-5 h-5 rounded-full bg-primary text-white grid place-items-center text-[10px] font-extrabold shrink-0\">1</span>\n              <p class=\"text-[11.5px] text-on-surface-variant leading-snug\"><strong class=\"text-on-surface\">Instant alert</strong> &mdash; nearest civic vet unit + on-call surgeon get your case with live GPS.</p>\n            </li>\n            <li class=\"flex gap-2.5 items-start\">\n              <span class=\"w-5 h-5 rounded-full bg-primary/15 text-primary grid place-items-center text-[10px] font-extrabold shrink-0\">2</span>\n              <p class=\"text-[11.5px] text-on-surface-variant leading-snug\"><strong class=\"text-on-surface\">SMS tracking</strong> &mdash; you get the team name, phone and ETA the moment it is assigned.</p>\n            </li>\n            <li class=\"flex gap-2.5 items-start\">\n              <span class=\"w-5 h-5 rounded-full bg-primary/15 text-primary grid place-items-center text-[10px] font-extrabold shrink-0\">3</span>\n              <p class=\"text-[11.5px] text-on-surface-variant leading-snug\"><strong class=\"text-on-surface\">Live case card</strong> &mdash; rescue progress (pickup &rarr; treatment &rarr; shelter) appears under <em>My Cases</em>.</p>\n            </li>\n          </ol>\n        </div>\n        <div class=\"grid grid-cols-2 gap-2\">\n          <div class=\"space-y-1.5\">\n            <label class=\"text-[12px] font-bold text-on-surface-variant\" for=\"reporter-name\">Your name</label>\n            <input id=\"reporter-name\" type=\"text\" autocomplete=\"name\" class=\"w-full h-11 px-3.5 bg-surface-container rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary border border-transparent\" placeholder=\"Full name\" />\n          </div>\n          <div class=\"space-y-1.5\">\n            <label class=\"text-[12px] font-bold text-on-surface-variant\" for=\"reporter-mobile\">Mobile for SMS</label>\n            <input id=\"reporter-mobile\" type=\"tel\" inputmode=\"numeric\" maxlength=\"10\" autocomplete=\"tel\" class=\"w-full h-11 px-3.5 bg-surface-container rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary border border-transparent\" placeholder=\"10-digit number\" />\n          </div>\n        </div>\n        <textarea class=\"w-full p-3 bg-surface-container rounded-xl text-[14px] focus:outline-none focus:ring-2 focus:ring-primary\" placeholder=\"Behavioral state or special instructions…\" rows=\"2\"></textarea>\n      </div>\n\n      <!-- SUCCESS -->\n      <div class=\"hidden py-5 text-center space-y-3\" id=\"step-success\">\n        <div class=\"w-16 h-16 rounded-full bg-primary/10 mx-auto grid place-items-center animate-pop\">\n          <span class=\"material-symbols-outlined text-primary text-[36px]\">check_circle</span>\n        </div>\n        <div>\n          <span class=\"text-[11px] font-extrabold px-3 py-1 rounded-full bg-secondary/10 text-secondary\">Triage ID: #PS-10499</span>\n          <h3 class=\"font-display font-bold text-[18px] text-on-surface mt-2\">Emergency Unit Alerted</h3>\n          <p class=\"text-[13px] text-on-surface-variant max-w-xs mx-auto mt-1\" id=\"success-eta-text\">Belgharia State Mobile Vet Van acknowledged case #PS-10499. ETA ≈ 14 minutes.</p>\n        </div>\n        <div class=\"pt-1 flex gap-2.5\">\n          <button class=\"flex-1 h-11 bg-primary text-white text-[13px] font-bold rounded-xl shadow-glow\" id=\"view-active-case-btn\">Track Real-Time Status</button>\n          <button class=\"px-4 h-11 bg-surface-container text-on-surface text-[13px] font-bold rounded-xl\" id=\"reset-form-btn\">New Case</button>\n        </div>\n      </div>\n\n      <!-- NAV -->\n      <div class=\"flex items-center gap-3 pt-1\" id=\"form-nav-controls\">\n        <button class=\"h-11 px-5 rounded-xl bg-surface-container text-on-surface font-bold text-[13px] disabled:opacity-30\" disabled id=\"prev-step-btn\" type=\"button\">Back</button>\n        <button class=\"flex-1 h-11 rounded-xl bg-primary text-white font-bold text-[13px] shadow-glow flex items-center justify-center gap-1.5 active:scale-[.98] transition-transform\" id=\"next-step-btn\" type=\"button\">\n          <span>Continue</span><span class=\"material-symbols-outlined text-[17px]\">arrow_forward</span>\n        </button>\n      </div>\n    </form>\n    </div>\n  </div>\n\n  <!-- 6. LIVE FIELD UNITS -->\n  <div class=\"card p-4 space-y-3 rise span-full\" data-page=\"nearby\">\n    <div class=\"flex items-center justify-between\">\n      <div class=\"flex items-center gap-2\">\n        <span class=\"material-symbols-outlined text-primary text-[20px]\">explore</span>\n        <h2 class=\"section-title text-[16px]\">Active Field Units</h2>\n      </div>\n      <span class=\"text-[11px] font-bold text-secondary flex items-center gap-1.5\">\n        <span class=\"w-2 h-2 rounded-full bg-secondary animate-pulse\"></span> 3 live\n      </span>\n    </div>\n    <!-- Filter chips -->\n    <div class=\"flex gap-2 -mx-1 px-1 overflow-x-auto pb-0.5\" id=\"nearby-filters\">\n      <button class=\"filter-chip px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-primary text-white shrink-0 transition-all\" data-filter=\"all\" type=\"button\">All</button>\n      <button class=\"filter-chip px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-surface-container text-on-surface-variant shrink-0 transition-all\" data-filter=\"ambulance\" type=\"button\">🚑 Ambulances</button>\n      <button class=\"filter-chip px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-surface-container text-on-surface-variant shrink-0 transition-all\" data-filter=\"clinic\" type=\"button\">🏥 Clinics</button>\n      <button class=\"filter-chip px-3 py-1.5 rounded-full text-[11.5px] font-bold bg-surface-container text-on-surface-variant shrink-0 transition-all\" data-filter=\"shelter\" type=\"button\">🏡 Shelters</button>\n    </div>\n    <div class=\"w-full h-44 rounded-2xl map-grid relative overflow-hidden flex flex-col justify-between p-3\">\n      <div class=\"map-road h-2.5 w-[140%] -left-[10%] top-[30%] rotate-6\"></div>\n      <div class=\"map-road h-2 w-[140%] -left-[10%] bottom-[28%] -rotate-3\"></div>\n      <div class=\"map-road w-2.5 h-[140%] -top-[10%] left-[30%] rotate-2\"></div>\n      <!-- radar pulse at center -->\n      <span class=\"absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border-2 border-primary/40 animate-ping\"></span>\n      <span class=\"absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-primary ring-4 ring-white shadow\"></span>\n      <div class=\"flex items-center justify-between z-10\">\n        <span class=\"text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-white/92 text-primary shadow-sm\">Coverage: Ward 1–28</span>\n        <span class=\"text-[10px] font-semibold px-2.5 py-1 rounded-full bg-white/92 text-on-surface-variant shadow-sm flex items-center gap-1\"><span class=\"material-symbols-outlined text-[12px] text-primary\">satellite_alt</span> Live 10s</span>\n      </div>\n      <div class=\"flex items-center justify-around z-10\" id=\"map-pins\">\n        <div class=\"bg-primary text-white rounded-full px-2.5 py-1.5 flex items-center gap-1.5 shadow-glow animate-bounce\" data-unit-type=\"ambulance\">\n          <span class=\"material-symbols-outlined text-[14px]\">ambulance</span><span class=\"text-[11px] font-extrabold\">Unit 04 · 0.8 km</span>\n        </div>\n        <div class=\"bg-ink text-white rounded-full px-2.5 py-1.5 flex items-center gap-1.5 shadow-lift scale-95\" data-unit-type=\"clinic\">\n          <span class=\"material-symbols-outlined text-[14px]\">local_hospital</span><span class=\"text-[11px] font-extrabold\">Salt Lake Vet · 2.1 km</span>\n        </div>\n      </div>\n      <div class=\"flex items-center justify-between z-10\">\n        <span class=\"text-[11px] font-semibold bg-white/92 px-2.5 py-1 rounded-lg text-on-surface-variant flex items-center gap-1\" data-unit-type=\"shelter\">\n          <span class=\"material-symbols-outlined text-[13px] text-primary\">home_work</span> Sector 1 Rescue Center\n        </span>\n        <a class=\"px-3 py-1.5 bg-secondary text-white text-[11px] font-extrabold rounded-lg shadow-md inline-flex items-center gap-1\" href=\"tel:1962\">\n          <span class=\"material-symbols-outlined text-[13px]\">phone_in_talk</span> Dispatch\n        </a>\n      </div>\n    </div>\n    <!-- ETA card -->\n    <div class=\"flex items-center gap-3 p-3 rounded-xl bg-primary/[.07] border border-primary/15\">\n      <div class=\"w-10 h-10 rounded-xl bg-primary grid place-items-center text-white shrink-0 shadow-glow\">\n        <span class=\"material-symbols-outlined text-[20px]\">timer</span>\n      </div>\n      <div class=\"flex-1 min-w-0\">\n        <p class=\"text-[13px] font-extrabold text-on-surface\">Nearest unit: <span class=\"text-primary\">Unit 04</span></p>\n        <p class=\"text-[11.5px] text-on-surface-variant\">Arriving in ≈ 8 min · Driver: Sk. Rahim</p>\n      </div>\n      <a class=\"px-3 py-2 rounded-xl bg-white text-primary text-[12px] font-extrabold border border-primary/20 shrink-0\" href=\"tel:1962\">Track</a>\n    </div>\n  </div>\n\n  <!-- 7. ACTIVE CASES -->\n  <div class=\"card p-4 space-y-3 rise span-full\" data-page=\"cases\">\n    <div class=\"flex items-center justify-between\">\n      <div>\n        <h2 class=\"section-title text-[16px]\">My Cases</h2>\n        <p class=\"text-[11.5px] text-on-surface-variant\">Track every rescue in real time</p>\n      </div>\n            <div class=\"flex items-center gap-2\">\n        <span class=\"text-[10px] font-bold text-on-surface-variant\" id=\"case-updated\">Updated just now</span>\n        <button class=\"w-7 h-7 rounded-lg bg-primary/10 text-primary grid place-items-center hover:bg-primary hover:text-white transition-colors\" id=\"case-refresh\" type=\"button\" aria-label=\"Refresh cases\">\n          <span class=\"material-symbols-outlined text-[15px]\" id=\"case-refresh-icon\">refresh</span>\n        </button>\n        <button class=\"text-[12px] text-primary font-bold hover:underline\">Ledger</button>\n      </div>\n    </div>\n    <!-- Case notifications -->\n    <div class=\"hidden\" id=\"case-notif-panel\">\n      <div class=\"flex items-center justify-between mb-2\">\n        <h3 class=\"text-[11px] font-extrabold uppercase tracking-[.1em] text-on-surface-variant flex items-center gap-1.5\">\n          <span class=\"material-symbols-outlined text-[14px] text-secondary\">notifications_active</span> Case updates\n        </h3>\n        <button class=\"text-[11px] font-bold text-primary hover:underline\" id=\"case-notif-clear\" type=\"button\">Mark all read</button>\n      </div>\n      <div class=\"space-y-2\" id=\"case-notif-list\">\n        <button class=\"case-notif w-full p-2.5 rounded-xl inner-box flex gap-2.5 items-start text-left hover:border-primary/40 transition-colors\" type=\"button\">\n          <div class=\"w-8 h-8 rounded-lg bg-secondary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-secondary\">local_hospital</span></div>\n          <div class=\"min-w-0 flex-1\">\n            <p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">#PS-10482 surgery 75% done at Belgharia OT</p>\n            <p class=\"text-[11px] text-on-surface-variant\">Live update &bull; 6 min ago</p>\n          </div>\n          <span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 case-notif-dot\"></span>\n        </button>\n        <button class=\"case-notif w-full p-2.5 rounded-xl inner-box flex gap-2.5 items-start text-left hover:border-primary/40 transition-colors\" type=\"button\">\n          <div class=\"w-8 h-8 rounded-lg bg-primary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-primary\">timer</span></div>\n          <div class=\"min-w-0 flex-1\">\n            <p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">Unit 04 ETA revised &mdash; now 6 min away</p>\n            <p class=\"text-[11px] text-on-surface-variant\">Belgharia Civic Team &bull; 12 min ago</p>\n          </div>\n          <span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 case-notif-dot\"></span>\n        </button>\n        <button class=\"case-notif w-full p-2.5 rounded-xl inner-box flex gap-2.5 items-start text-left hover:border-primary/40 transition-colors\" type=\"button\">\n          <div class=\"w-8 h-8 rounded-lg bg-tertiary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[16px] text-tertiary\">health_and_safety</span></div>\n          <div class=\"min-w-0 flex-1\">\n            <p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">#PS-10390 shifted to shelter recovery ward</p>\n            <p class=\"text-[11px] text-on-surface-variant\">State Gaushala &bull; 2 hrs ago</p>\n          </div>\n          <span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 case-notif-dot\"></span>\n        </button>\n      </div>\n    </div>\n    <!-- Case stats -->\n    <div class=\"grid grid-cols-3 gap-2\">\n      <div class=\"p-2 rounded-xl bg-primary/[.07] border border-primary/15 text-center\">\n        <div class=\"font-display font-extrabold text-[17px] text-primary leading-none\">2</div>\n        <div class=\"text-[9px] font-bold uppercase tracking-wider text-on-surface-variant mt-1\">Active</div>\n      </div>\n      <div class=\"p-2 rounded-xl bg-secondary/[.07] border border-secondary/15 text-center\">\n        <div class=\"font-display font-extrabold text-[17px] text-secondary leading-none\">1</div>\n        <div class=\"text-[9px] font-bold uppercase tracking-wider text-on-surface-variant mt-1\">In Transit</div>\n      </div>\n      <div class=\"p-2 rounded-xl bg-tertiary/[.07] border border-tertiary/15 text-center\">\n        <div class=\"font-display font-extrabold text-[17px] text-tertiary leading-none\">14</div>\n        <div class=\"text-[9px] font-bold uppercase tracking-wider text-on-surface-variant mt-1\">Resolved</div>\n      </div>\n    </div>\n    <!-- Tabs -->\n    <div class=\"flex gap-1 p-1 rounded-xl bg-surface-container\" id=\"case-tabs\">\n      <button class=\"case-tab flex-1 py-2 rounded-lg text-[12.5px] font-extrabold bg-white text-primary shadow-sm transition-all\" data-tab=\"active\" type=\"button\">Active (2)</button>\n      <button class=\"case-tab flex-1 py-2 rounded-lg text-[12.5px] font-bold text-on-surface-variant transition-all\" data-tab=\"resolved\" type=\"button\">Resolved (14)</button>\n    </div>\n\n        <!-- Search cases -->\n    <div class=\"relative\">\n      <span class=\"material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-on-surface-variant\">search</span>\n      <input id=\"case-search\" type=\"search\" placeholder=\"Search Case ID or animal name\" class=\"w-full h-10 pl-9 pr-3 bg-surface-container rounded-xl text-[13px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary border border-transparent\" />\n    </div>\n    <!-- ACTIVE LIST -->\n    <div class=\"space-y-3\" id=\"tab-active\">\n      <div class=\"inner-box space-y-2.5\" style=\"padding:14px\">\n        <div class=\"flex items-center justify-between\">\n          <span class=\"text-[11px] font-extrabold text-primary px-2 py-0.5 rounded-md bg-primary/10\">#PS-10482</span>\n          <span class=\"flex items-center gap-1.5\"><span class=\"text-[10px] font-extrabold text-white bg-secondary px-1.5 py-0.5 rounded-md\">ETA 6 min</span><span class=\"text-[11px] font-bold text-secondary flex items-center gap-1.5\"><span class=\"w-1.5 h-1.5 rounded-full bg-secondary animate-pulse\"></span> In Treatment</span></span>\n        </div>\n        <div>\n          <p class=\"text-[14px] font-bold text-on-surface\">Injured Street Dog (Hind Paw Trauma)</p>\n          <p class=\"text-[12px] text-on-surface-variant\">Shyambazar Five Point • Belgharia Civic Team</p>\n        </div>\n        <!-- Vertical mini timeline -->\n        <div class=\"space-y-0 pt-1\">\n          <div class=\"flex gap-2.5 items-start\">\n            <div class=\"flex flex-col items-center\">\n              <span class=\"w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-primary/20\"></span>\n              <span class=\"w-0.5 h-5 bg-primary/30\"></span>\n            </div>\n            <div class=\"-mt-0.5\"><p class=\"text-[12px] font-bold text-on-surface\">Intake registered</p><p class=\"text-[10.5px] text-on-surface-variant\">08:30 AM ✓</p></div>\n          </div>\n          <div class=\"flex gap-2.5 items-start\">\n            <div class=\"flex flex-col items-center\">\n              <span class=\"w-2.5 h-2.5 rounded-full bg-primary ring-4 ring-primary/20\"></span>\n              <span class=\"w-0.5 h-5 bg-primary/30\"></span>\n            </div>\n            <div class=\"-mt-0.5\"><p class=\"text-[12px] font-bold text-on-surface\">Ambulance dispatched</p><p class=\"text-[10.5px] text-on-surface-variant\">08:52 AM ✓</p></div>\n          </div>\n          <div class=\"flex gap-2.5 items-start\">\n            <div class=\"flex flex-col items-center\">\n              <span class=\"w-2.5 h-2.5 rounded-full bg-secondary ring-4 ring-secondary/20 animate-pulse\"></span>\n              <span class=\"w-0.5 h-5 bg-surface-container-high\"></span>\n            </div>\n            <div class=\"-mt-0.5\"><p class=\"text-[12px] font-bold text-secondary\">Surgery at Belgharia OT</p><p class=\"text-[10.5px] text-on-surface-variant\">In progress · 75%</p></div>\n          </div>\n          <div class=\"flex gap-2.5 items-start opacity-45\">\n            <span class=\"w-2.5 h-2.5 rounded-full bg-surface-container-high mt-0.5\"></span>\n            <div class=\"-mt-0.5\"><p class=\"text-[12px] font-bold text-on-surface-variant\">Foster / release</p><p class=\"text-[10.5px] text-on-surface-variant\">Pending</p></div>\n          </div>\n        </div>\n        <div class=\"w-full bg-surface-container rounded-full h-1.5 overflow-hidden\">\n          <div class=\"h-full rounded-full\" style=\"width:75%; background:linear-gradient(90deg,#1f6f4a,#3f9d70)\"></div>\n        </div>\n        <div class=\"flex justify-between text-[10.5px] text-on-surface-variant pb-0.5\"><span>Surgery progress</span><span class=\"font-extrabold text-secondary\">75%</span></div>\n        <div class=\"flex gap-2 pt-1\">\n          <button class=\"flex-1 h-9 rounded-xl bg-primary text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1 shadow-glow active:scale-95 transition-transform\" type=\"button\"><span class=\"material-symbols-outlined text-[15px]\">call</span> Call Squad</button>\n          <button class=\"flex-1 h-9 rounded-xl bg-surface-container text-on-surface text-[12px] font-extrabold inline-flex items-center justify-center gap-1 border border-ink/10 active:scale-95 transition-transform\" type=\"button\"><span class=\"material-symbols-outlined text-[15px]\">map</span> Live Map</button>\n        </div>      </div>\n      <div class=\"inner-box space-y-2\" style=\"padding:14px\">\n        <div class=\"flex items-center justify-between\">\n          <span class=\"text-[11px] font-extrabold text-on-surface-variant px-2 py-0.5 rounded-md bg-white\">#PS-10390</span>\n          <span class=\"text-[11px] font-bold text-primary\">Sheltered &amp; Stable</span>\n        </div>\n        <div>\n          <p class=\"text-[14px] font-bold text-on-surface\">Abandoned Indigenous Gir Calf</p>\n          <p class=\"text-[12px] text-on-surface-variant\">Rajarhat Expressway • State Gaushala Care</p>\n        </div>\n                <div class=\"w-full bg-surface-container rounded-full h-1.5 overflow-hidden\">\n          <div class=\"h-full rounded-full\" style=\"width:40%; background:linear-gradient(90deg,#14584a,#3f9d70)\"></div>\n        </div>\n        <div class=\"flex justify-between text-[10.5px] text-on-surface-variant pb-0.5\"><span>Shelter recovery</span><span class=\"font-extrabold text-primary\">40%</span></div>\n        <div class=\"flex gap-2 pt-0.5\">\n          <button class=\"flex-1 h-9 rounded-xl bg-surface-container text-on-surface text-[12px] font-extrabold inline-flex items-center justify-center gap-1 border border-ink/10 active:scale-95 transition-transform\" type=\"button\">Health Log <span class=\"material-symbols-outlined text-[14px]\">arrow_forward</span></button>\n          <button class=\"flex-1 h-9 rounded-xl bg-primary text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1 shadow-glow active:scale-95 transition-transform\" type=\"button\"><span class=\"material-symbols-outlined text-[15px]\">call</span> Call Shelter</button>\n        </div>\n      </div>\n    </div>\n\n    <!-- RESOLVED LIST -->\n    <div class=\"space-y-2 hidden\" id=\"tab-resolved\">\n      <div class=\"p-3 rounded-xl inner-box flex items-center gap-3 opacity-80\">\n        <div class=\"w-9 h-9 rounded-xl bg-primary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[17px] text-primary\">check_circle</span></div>\n        <div class=\"flex-1 min-w-0\">\n          <p class=\"text-[13px] font-bold text-on-surface truncate\">Paralyzed street dog — rehab</p>\n          <p class=\"text-[11px] text-on-surface-variant\">#PS-10288 • Released 12 Sep</p>\n        </div>\n        <span class=\"text-[10px] font-extrabold text-primary bg-primary/10 px-2 py-1 rounded-md\">DONE</span>\n      </div>\n      <div class=\"p-3 rounded-xl inner-box flex items-center gap-3 opacity-80\">\n        <div class=\"w-9 h-9 rounded-xl bg-primary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[17px] text-primary\">check_circle</span></div>\n        <div class=\"flex-1 min-w-0\">\n          <p class=\"text-[13px] font-bold text-on-surface truncate\">Calf stuck in marsh — freed</p>\n          <p class=\"text-[11px] text-on-surface-variant\">#PS-10254 • Released 8 Sep</p>\n        </div>\n        <span class=\"text-[10px] font-extrabold text-primary bg-primary/10 px-2 py-1 rounded-md\">DONE</span>\n      </div>\n      <div class=\"p-3 rounded-xl inner-box flex items-center gap-3 opacity-80\">\n        <div class=\"w-9 h-9 rounded-xl bg-primary/10 grid place-items-center shrink-0\"><span class=\"material-symbols-outlined text-[17px] text-primary\">check_circle</span></div>\n        <div class=\"flex-1 min-w-0\">\n          <p class=\"text-[13px] font-bold text-on-surface truncate\">Kitten eye infection treatment</p>\n          <p class=\"text-[11px] text-on-surface-variant\">#PS-10199 • Released 2 Sep</p>\n        </div>\n        <span class=\"text-[10px] font-extrabold text-primary bg-primary/10 px-2 py-1 rounded-md\">DONE</span>\n      </div>\n      <button class=\"w-full py-2.5 rounded-xl bg-surface-container text-[12.5px] font-bold text-on-surface-variant hover:text-primary transition-colors\">Load older cases ↓</button>\n    </div>\n  </div>\n\n  <!-- 8. FACILITIES -->\n  <div class=\"space-y-2.5 rise\" data-page=\"nearby\">\n    <div class=\"flex items-center justify-between px-0.5\">\n      <h2 class=\"section-title text-[16px]\">Verified Clinical Facilities</h2>\n      <span class=\"text-[11px] text-primary font-bold flex items-center gap-1\"><span class=\"material-symbols-outlined text-[13px]\">my_location</span> Near 700004</span>\n    </div>\n    <div class=\"card p-4 space-y-3\">\n      <div class=\"flex gap-3\">\n        <div class=\"w-11 h-11 rounded-xl bg-primary/10 grid place-items-center shrink-0\">\n          <span class=\"material-symbols-outlined text-primary text-[21px]\">local_hospital</span>\n        </div>\n        <div class=\"flex-1 min-w-0\">\n          <div class=\"flex items-start justify-between gap-2\">\n            <div class=\"min-w-0 flex-1\">\n              <div class=\"flex items-start gap-1.5\">\n                <h3 class=\"font-display font-bold text-[15px] leading-snug\">Salt Lake State Vet Polyclinic</h3>\n                <span class=\"material-symbols-outlined text-primary text-[15px] shrink-0 mt-0.5\">verified</span>\n              </div>\n              <p class=\"text-[12px] text-on-surface-variant leading-snug mt-0.5\">Trauma Surgery, Digital X-Ray, Inpatient Kennels</p>\n              <div class=\"flex items-center gap-2 mt-1.5\">\n                <span class=\"flex items-center gap-0.5 text-[11px] font-extrabold text-tertiary\"><span class=\"material-symbols-outlined text-[13px]\">star</span> 4.8</span>\n                <span class=\"text-[11px] text-on-surface-variant\">• 312 cases • 1.8 km</span>\n              </div>\n            </div>\n            <span class=\"text-[10px] font-extrabold px-2 py-1 rounded-md bg-primary/10 text-primary shrink-0 whitespace-nowrap\">24x7 OPEN</span>\n          </div>\n        </div>\n      </div>\n      <div class=\"flex gap-2\">\n        <a class=\"flex-1 py-2.5 rounded-xl bg-surface-container text-primary text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5\" href=\"tel:03323371962\"><span class=\"material-symbols-outlined text-[16px]\">call</span> Call</a>\n        <button class=\"flex-1 py-2.5 rounded-xl bg-primary text-white text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-glow\"><span class=\"material-symbols-outlined text-[16px]\">directions</span> Navigate</button>\n      </div>\n    </div>\n    <div class=\"card p-4 space-y-3\">\n      <div class=\"flex gap-3\">\n        <div class=\"w-11 h-11 rounded-xl bg-secondary/10 grid place-items-center shrink-0\">\n          <span class=\"material-symbols-outlined text-secondary text-[21px]\">local_pharmacy</span>\n        </div>\n        <div class=\"flex-1 min-w-0\">\n          <div class=\"flex items-start justify-between gap-2\">\n            <div class=\"min-w-0 flex-1\">\n              <h3 class=\"font-display font-bold text-[15px] leading-snug\">Beleghata Municipal Animal Ward</h3>\n              <p class=\"text-[12px] text-on-surface-variant leading-snug mt-0.5\">Sterilization, Anti-Rabies Vaccination, Wound Care</p>\n              <div class=\"flex items-center gap-2 mt-1.5\">\n                <span class=\"flex items-center gap-0.5 text-[11px] font-extrabold text-tertiary\"><span class=\"material-symbols-outlined text-[13px]\">star</span> 4.5</span>\n                <span class=\"text-[11px] text-on-surface-variant\">• 186 cases • 3.2 km</span>\n              </div>\n            </div>\n            <span class=\"text-[10px] font-extrabold px-2 py-1 rounded-md bg-surface-container text-on-surface-variant shrink-0 whitespace-nowrap\">TILL 8 PM</span>\n          </div>\n        </div>\n      </div>\n      <div class=\"flex gap-2\">\n        <a class=\"flex-1 py-2.5 rounded-xl bg-surface-container text-primary text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5\" href=\"tel:03323700012\"><span class=\"material-symbols-outlined text-[16px]\">call</span> Call</a>\n        <button class=\"flex-1 py-2.5 rounded-xl bg-surface-container text-primary text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5\"><span class=\"material-symbols-outlined text-[16px]\">directions</span> Map</button>\n      </div>\n    </div>\n  </div>\n\n  <!-- 9. RESCUE STORIES -->\n  <div class=\"space-y-3 rise span-full\" data-page=\"home\">\n    <div class=\"flex items-center justify-between px-0.5\">\n      <div>\n        <h2 class=\"section-title text-[16px]\">Field Operations &amp; Outreach</h2>\n        <p class=\"text-[12px] text-on-surface-variant\">Verified interventions in West Bengal</p>\n      </div>\n      <span class=\"text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-ink text-primary-fixed\">Civic Record</span>\n    </div>\n    <article class=\"card overflow-hidden\">\n      <div class=\"relative h-44\">\n        <img class=\"w-full h-full object-cover\" alt=\"Rescue workers bandaging a street dog's paw\" src=\"https://images.unsplash.com/photo-1601758228041-f3b2795255f1?w=800&amp;h=500&amp;fit=crop\"/>\n        <div class=\"absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent\"></div>\n        <span class=\"absolute top-3 left-3 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-primary/95 text-white backdrop-blur\">Under Treatment &amp; Healing</span>\n        <span class=\"absolute bottom-2.5 right-3 text-[11px] font-bold text-white/90\">Belgharia Zone • #PS-10482</span>\n      </div>\n      <div class=\"p-4 space-y-1.5\">\n        <h3 class=\"font-display font-bold text-[15px]\">Shyambazar Street Dog: Complex Fracture Care</h3>\n        <p class=\"text-[12.5px] text-on-surface-variant leading-relaxed\">Reported by local shopkeepers at 08:30 AM after a cart accident. The civic veterinary triage team sanitized the wound, applied external fixation, and administered pain management on site.</p>\n        <div class=\"pt-2 flex items-center justify-between text-[11.5px] border-t border-ink/5\">\n          <span class=\"font-bold text-primary\">Dr. Suniti Sen (State Vet Officer)</span>\n          <span class=\"text-on-surface-variant\">Updated 40m ago</span>\n        </div>\n      </div>\n    </article>\n    <article class=\"card overflow-hidden\">\n      <div class=\"relative h-44\">\n        <img class=\"w-full h-full object-cover\" alt=\"Veterinarian examining a rural cow\" src=\"https://images.unsplash.com/photo-1516467508483-a7212febe31a?w=800&amp;h=500&amp;fit=crop\"/>\n        <div class=\"absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent\"></div>\n        <span class=\"absolute top-3 left-3 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-secondary text-white backdrop-blur\">Livestock Welfare Camp</span>\n        <span class=\"absolute bottom-2.5 right-3 text-[11px] font-bold text-white/90\">Nadia District Rural Mission</span>\n      </div>\n      <div class=\"p-4 space-y-1.5\">\n        <h3 class=\"font-display font-bold text-[15px]\">Dairy Cow Respiratory Screening in Rural Nadia</h3>\n        <p class=\"text-[12.5px] text-on-surface-variant leading-relaxed\">Doorstep clinical intervention preventing bovine pneumonia across 42 smallholder dairy households. Free deworming boluses and minerals distributed under Animal Welfare Outreach.</p>\n        <div class=\"pt-2 flex items-center justify-between text-[11.5px] border-t border-ink/5\">\n          <span class=\"font-bold text-primary\">Directorate of Animal Husbandry</span>\n          <span class=\"text-on-surface-variant\">Case #RD-8841</span>\n        </div>\n      </div>\n    </article>\n  </div>\n\n  <!-- 10. RESPONDERS -->\n  <div class=\"card p-4 space-y-3 rise\" data-page=\"home\">\n    <div>\n      <h2 class=\"section-title text-[16px]\">Ground Responders &amp; First Aiders</h2>\n      <p class=\"text-[12px] text-on-surface-variant\">Certified Animal First Aiders active this week</p>\n    </div>\n    <div class=\"flex items-center gap-3 p-3 rounded-xl inner-box\">\n      <div class=\"w-14 h-14 rounded-2xl overflow-hidden shrink-0 shadow-md ring-2 ring-white\">\n        <img class=\"w-full h-full object-cover\" alt=\"Responder portrait\" src=\"https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&amp;h=120&amp;fit=crop\"/>\n      </div>\n      <div class=\"min-w-0 flex-1\">\n        <div class=\"flex items-center justify-between gap-2\">\n          <h4 class=\"font-display font-bold text-[15px] truncate\">Arjun Mukherjee</h4>\n          <span class=\"text-[10px] font-extrabold text-primary bg-primary/10 px-2 py-0.5 rounded-md shrink-0\">North Zone Lead</span>\n        </div>\n        <p class=\"text-[12px] text-on-surface-variant\">38 verified responses • Paraveterinary Certified</p>\n        <span class=\"text-[11px] font-bold text-secondary\">Active: Shyambazar → Maniktala</span>\n      </div>\n    </div>\n  </div>\n\n  <!-- 11. ADVISORIES -->\n  <div class=\"card p-4 space-y-3 rise\" data-page=\"home\">\n    <div class=\"flex items-center gap-2\">\n      <span class=\"material-symbols-outlined text-primary text-[20px]\">policy</span>\n      <h2 class=\"section-title text-[16px]\">Public Veterinary Advisories</h2>\n    </div>\n    <div class=\"space-y-2\">\n      <div class=\"p-3 rounded-xl bg-surface-container flex items-center justify-between gap-2\">\n        <div class=\"min-w-0\">\n          <p class=\"text-[13px] font-bold truncate\">Monsoon Rabies &amp; Leptospirosis Protocol 2024</p>\n          <p class=\"text-[11.5px] text-on-surface-variant\">Animal Resources Development • Circ. 88/B</p>\n        </div>\n        <button aria-label=\"Download\" class=\"w-9 h-9 rounded-xl bg-white grid place-items-center text-primary shadow-sm shrink-0 hover:scale-105 transition-transform\">\n          <span class=\"material-symbols-outlined text-[18px]\">download</span>\n        </button>\n      </div>\n      <div class=\"p-3 rounded-xl bg-surface-container flex items-center justify-between gap-2\">\n        <div class=\"min-w-0\">\n          <p class=\"text-[13px] font-bold truncate\">Lumpy Skin Disease Surveillance Guidelines</p>\n          <p class=\"text-[11.5px] text-on-surface-variant\">Livestock Health &amp; Disease Control Mission</p>\n        </div>\n        <button aria-label=\"Download\" class=\"w-9 h-9 rounded-xl bg-white grid place-items-center text-primary shadow-sm shrink-0 hover:scale-105 transition-transform\">\n          <span class=\"material-symbols-outlined text-[18px]\">download</span>\n        </button>\n      </div>\n    </div>\n  </div>\n\n  <!-- 12. FOOTER -->\n  <div class=\"p-4 rounded-2xl bg-ink text-white space-y-3 rise span-full\" data-page=\"home\">\n    <div class=\"flex items-center justify-between\">\n      <div class=\"flex items-center gap-1.5 text-white/70 text-[12px] font-bold\">\n        <span class=\"material-symbols-outlined text-[16px]\">g_translate</span><span>Portal Language</span>\n      </div>\n      <div class=\"flex items-center gap-1 text-[11px] font-bold\">\n        <button class=\"px-2.5 py-1 rounded-lg bg-primary text-white\">English</button>\n        <button class=\"px-2.5 py-1 rounded-lg bg-white/10 text-white/80\">বাংলা</button>\n        <button class=\"px-2.5 py-1 rounded-lg bg-white/10 text-white/80\">हिन्दी</button>\n      </div>\n    </div>\n    <div class=\"pt-1 text-center space-y-1.5 border-t border-white/10\">\n      <p class=\"text-[11.5px] font-extrabold text-primary-fixed\">Animal Welfare Board of India (AWBI) &amp; Municipal Civic Triage</p>\n      <p class=\"text-[11px] text-white/55 leading-relaxed\">PashuSahay is a civic welfare interface. For major road blockages or extreme bovine emergencies, dial 1962 or your local police dispatch immediately.</p>\n      <p class=\"text-[10px] text-white/35 pb-1\">© 2026 PashuSahay • Built for animal welfare</p>\n    </div>\n  </div>\n\n</main>\n\n  <!-- BOTTOM NAV -->\n<nav class=\"fixed bottom-0 w-full z-50 pb-safe bg-white/90 backdrop-blur-xl border-t border-ink/5 shadow-[0_-4px_20px_rgba(10,51,42,.06)]\">\n  <div class=\"shell mx-auto h-16 px-2 flex items-end justify-between\">\n    <button class=\"nav-btn group relative flex flex-col items-center justify-center flex-1 h-14 rounded-2xl text-on-surface-variant\" data-page-btn=\"home\" type=\"button\">\n      <span class=\"nav-pill absolute inset-0 rounded-2xl bg-primary/10 scale-0 opacity-0 transition-all duration-300\"></span>\n      <span class=\"relative material-symbols-outlined text-[22px] transition-transform duration-300\">home</span>\n      <span class=\"relative text-[10px] mt-0.5 font-semibold\">Home</span>\n    </button>\n    <button class=\"nav-btn group relative flex flex-col items-center justify-center flex-1 h-14 rounded-2xl text-on-surface-variant\" data-page-btn=\"report\" type=\"button\">\n      <span class=\"nav-pill absolute inset-0 rounded-2xl bg-primary/10 scale-0 opacity-0 transition-all duration-300\"></span>\n      <span class=\"relative w-9 h-9 rounded-xl bg-primary text-white grid place-items-center shadow-glow mb-0.5 transition-all duration-300 nav-fab\">\n        <span class=\"material-symbols-outlined text-[20px]\">emergency_share</span>\n      </span>\n      <span class=\"relative text-[10px] font-semibold nav-label\">Report</span>\n    </button>\n    <button class=\"nav-btn group relative flex flex-col items-center justify-center flex-1 h-14 rounded-2xl text-on-surface-variant\" data-page-btn=\"nearby\" type=\"button\">\n      <span class=\"nav-pill absolute inset-0 rounded-2xl bg-primary/10 scale-0 opacity-0 transition-all duration-300\"></span>\n      <span class=\"relative material-symbols-outlined text-[22px] transition-transform duration-300\">near_me</span>\n      <span class=\"relative text-[10px] mt-0.5 font-semibold\">Nearby</span>\n    </button>\n    <button class=\"nav-btn group relative flex flex-col items-center justify-center flex-1 h-14 rounded-2xl text-on-surface-variant\" data-page-btn=\"cases\" type=\"button\">\n      <span class=\"nav-pill absolute inset-0 rounded-2xl bg-primary/10 scale-0 opacity-0 transition-all duration-300\"></span>\n      <span class=\"relative material-symbols-outlined text-[22px] transition-transform duration-300\">assignment</span>\n      <span class=\"relative text-[10px] mt-0.5 font-semibold\">Cases</span>\n      <span class=\"absolute -top-1 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-white text-[10px] font-extrabold grid place-items-center ring-2 ring-white shadow-sm transition-transform nav-cases-bell hidden\" id=\"nav-cases-bell\" title=\"Case notifications\">\n        <span id=\"nav-cases-count\">3</span>\n      </span>\n    </button>\n  </div>\n</nav>\n\n<script>\n(function initPashuSahay() {\n  // ---- BUTTON-BASED PAGE ROUTER (no scrolling between pages) ----\n  const PAGE_TITLES = { home: \"Home\", report: \"Report Animal\", nearby: \"Nearby\", cases: \"My Cases\" };\n  const pageSections = document.querySelectorAll('main [data-page]');\n  const navButtons = document.querySelectorAll('[data-page-btn]');\n  let activePage = 'home';\n\n  function showPage(page) {\n    if (!PAGE_TITLES[page]) page = 'home';\n    activePage = page;\n\n    // Hide/show sections with fade\n    pageSections.forEach(sec => {\n      const match = sec.getAttribute('data-page') === page;\n      if (match) {\n        sec.classList.remove('hidden');\n        sec.classList.remove('rise');\n        void sec.offsetWidth;      // restart animation\n        sec.classList.add('rise');\n      } else {\n        sec.classList.add('hidden');\n      }\n    });\n\n    // Active nav state → triggers pill + bounce animation\n    navButtons.forEach(btn => {\n      const on = btn.getAttribute('data-page-btn') === page;\n      const wasOn = btn.classList.contains('nav-active');\n      if (on && !wasOn) {\n        btn.classList.remove('nav-active');\n        void btn.offsetWidth;      // restart animation\n      }\n      btn.classList.toggle('nav-active', on);\n      btn.classList.toggle('text-on-surface-variant', !on);\n    });\n\n    // Reset scroll to top of the page container (it only scrolls within a page if needed)\n    const main = document.querySelector('main');\n    if (main) main.scrollTo({ top: 0, behavior: 'smooth' });\n  }\n\n  navButtons.forEach(btn => {\n    btn.addEventListener('click', () => showPage(btn.getAttribute('data-page-btn')));\n  });\n\n  // ---- MENU / NOTIFICATION DRAWER ----\n  const drawer = document.getElementById('menu-drawer');\n  const drawerPanel = document.getElementById('menu-panel');\n  const drawerBackdrop = document.getElementById('menu-backdrop');\n  const openMenuBtn = document.getElementById('menu-open-btn');\n  const closeMenuBtn = document.getElementById('menu-close-btn');\n\n  function openDrawer() {\n    if (!drawer) return;\n    drawer.classList.remove('hidden');\n    requestAnimationFrame(() => {\n      drawerBackdrop.classList.remove('opacity-0');\n      drawerPanel.classList.remove('translate-x-full');\n    });\n  }\n  function closeDrawer() {\n    if (!drawer) return;\n    drawerBackdrop.classList.add('opacity-0');\n    drawerPanel.classList.add('translate-x-full');\n    setTimeout(() => drawer.classList.add('hidden'), 300);\n  }\n  if (openMenuBtn) openMenuBtn.addEventListener('click', openDrawer);\n  if (closeMenuBtn) closeMenuBtn.addEventListener('click', closeDrawer);\n  if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeDrawer);\n\n  // Drawer quick links → switch page + close\n  document.querySelectorAll('.drawer-link').forEach(link => {\n    link.addEventListener('click', () => {\n      showPage(link.getAttribute('data-goto'));\n      closeDrawer();\n    });\n  });\n\n  // Mark all notifications read\n  const markReadBtn = document.getElementById('mark-read-btn');\n  if (markReadBtn) {\n    markReadBtn.addEventListener('click', () => {\n      document.querySelectorAll('#notif-list .dot').forEach(d => d.style.display = 'none');\n      const badge = document.getElementById('menu-badge');\n      if (badge) badge.style.display = 'none';\n      markReadBtn.textContent = 'All caught up ✓';\n      markReadBtn.classList.add('text-on-surface-variant');\n    });\n  }\n\n  // Offline mode toggle\n  const offToggle = document.getElementById('offline-toggle');\n  const offKnob = document.getElementById('offline-knob');\n  const offBanner = document.getElementById('offline-banner');\n  if (offToggle && offKnob) {\n    offToggle.addEventListener('click', () => {\n      const on = offKnob.classList.toggle('translate-x-4');\n      offToggle.classList.toggle('bg-primary', on);\n      offToggle.classList.toggle('bg-surface-container-high', !on);\n      if (offBanner) offBanner.classList.toggle('hidden', !on);\n      if (on) showPage('home');\n    });\n  }\n\n  // Generic data-goto buttons (quick services etc.)\n  document.querySelectorAll('[data-goto]').forEach(el => {\n    if (el.classList.contains('drawer-link')) return;   // drawer links handled above\n    el.addEventListener('click', () => showPage(el.getAttribute('data-goto')));\n  });\n\n  // View-all → go to nearby\n  const viewAllBtn = document.getElementById('view-all-services');\n  if (viewAllBtn) viewAllBtn.addEventListener('click', () => showPage('nearby'));\n\n  // ---- ANIMATED COUNTER (impact stats) ----\n  function animateCounter(el) {\n    const target = parseInt(el.getAttribute('data-count'), 10);\n    if (!target) return;\n    const dur = 1400, start = performance.now();\n    function tick(now) {\n      const p = Math.min((now - start) / dur, 1);\n      const eased = 1 - Math.pow(1 - p, 3);\n      el.textContent = Math.round(target * eased).toLocaleString('en-IN');\n      if (p < 1) requestAnimationFrame(tick);\n    }\n    requestAnimationFrame(tick);\n  }\n  document.querySelectorAll('[data-count]').forEach(el => {\n    const io = new IntersectionObserver(entries => {\n      entries.forEach(e => { if (e.isIntersecting) { animateCounter(el); io.disconnect(); } });\n    }, { threshold: .5 });\n    io.observe(el);\n  });\n\n  // ---- FIRST AID TIP ROTATOR ----\n  const TIPS = [\n    \"Never move a spinal-injured animal without a stretcher — stabilize the neck and call 1962.\",\n    \"Control bleeding with firm, direct pressure using a clean cloth for a full 10 minutes.\",\n    \"For suspected poisoning, do NOT induce water — rush to the nearest vet within 30 minutes.\",\n    \"Keep 2 metres from an aggressive stray; capture with a leash loop, never by hand.\",\n    \"In heat stroke, cool the animal gradually with room-temp water — ice water shocks the body.\"\n  ];\n  let tipIdx = 0;\n  const tipText = document.getElementById('tip-text');\n  const nextTipBtn = document.getElementById('next-tip-btn');\n  if (nextTipBtn && tipText) {\n    nextTipBtn.addEventListener('click', () => {\n      tipIdx = (tipIdx + 1) % TIPS.length;\n      tipText.style.opacity = '0';\n      tipText.style.transform = 'translateY(6px)';\n      tipText.style.transition = 'all .25s';\n      setTimeout(() => {\n        tipText.textContent = TIPS[tipIdx];\n        tipText.style.opacity = '1';\n        tipText.style.transform = 'translateY(0)';\n      }, 250);\n    });\n  }\n\n  // ---- CASE TABS ----\n  const caseTabs = document.querySelectorAll('.case-tab');\n  caseTabs.forEach(tab => {\n    tab.addEventListener('click', () => {\n      caseTabs.forEach(t => {\n        t.classList.remove('bg-white', 'text-primary', 'shadow-sm', 'font-extrabold');\n        t.classList.add('font-bold', 'text-on-surface-variant');\n      });\n      tab.classList.add('bg-white', 'text-primary', 'shadow-sm', 'font-extrabold');\n      tab.classList.remove('font-bold', 'text-on-surface-variant');\n      const name = tab.getAttribute('data-tab');\n      document.getElementById('tab-active').classList.toggle('hidden', name !== 'active');\n      document.getElementById('tab-resolved').classList.toggle('hidden', name !== 'resolved');\n    });\n  });\n\n  // ---- NEARBY FILTER CHIPS ----\n  const filterChips = document.querySelectorAll('.filter-chip');\n  filterChips.forEach(chip => {\n    chip.addEventListener('click', () => {\n      filterChips.forEach(c => {\n        c.classList.remove('bg-primary', 'text-white');\n        c.classList.add('bg-surface-container', 'text-on-surface-variant');\n      });\n      chip.classList.add('bg-primary', 'text-white');\n      chip.classList.remove('bg-surface-container', 'text-on-surface-variant');\n      const f = chip.getAttribute('data-filter');\n      document.querySelectorAll('[data-unit-type]').forEach(u => {\n        const show = f === 'all' || u.getAttribute('data-unit-type') === f;\n        u.style.opacity = show ? '1' : '.25';\n        u.style.filter = show ? 'none' : 'grayscale(1)';\n        u.style.transition = 'all .3s';\n      });\n    });\n  });\n\n  let currentStep = 1;\n  const totalSteps = 5;\n  let selectedSpecies = \"Dog (Indie / Pet)\";\n\n  const stepBadge = document.getElementById('step-badge');\n  const progressBar = document.getElementById('form-progress-bar');\n  const prevBtn = document.getElementById('prev-step-btn');\n  const nextBtn = document.getElementById('next-step-btn');\n  const navControls = document.getElementById('form-nav-controls');\n  const successPanel = document.getElementById('step-success');\n  const summarySpecies = document.getElementById('summary-species');\n  const summaryCondition = document.getElementById('summary-condition');\n  const reportCard = document.getElementById('report-workflow-card');\n\n  // Species chips\n  const speciesChips = document.querySelectorAll('.species-chip');\n  speciesChips.forEach(chip => {\n    if (chip.dataset.species === selectedSpecies) chip.classList.add('chip-selected');\n    chip.addEventListener('click', () => {\n      speciesChips.forEach(c => c.classList.remove('chip-selected'));\n      chip.classList.add('chip-selected');\n      selectedSpecies = chip.getAttribute('data-species');\n      if (summarySpecies) summarySpecies.textContent = selectedSpecies;\n    });\n  });\n\n  // Keep summary condition in sync\n  document.querySelectorAll('input[name=\"condition\"]').forEach(radio => {\n    radio.addEventListener('change', () => {\n      const label = radio.closest('label');\n      if (label && summaryCondition) summaryCondition.textContent = label.querySelector('span').textContent.trim();\n    });\n  });\n\n  function updateStepView() {\n    for (let i = 1; i <= totalSteps; i++) {\n      const panel = document.getElementById(`step-${i}-content`);\n      if (panel) panel.classList.add('hidden');\n    }\n    const activePanel = document.getElementById(`step-${currentStep}-content`);\n    if (activePanel) {\n      activePanel.classList.remove('hidden');\n      activePanel.classList.remove('step-panel');\n      void activePanel.offsetWidth; // retrigger animation\n      activePanel.classList.add('step-panel');\n    }\n    if (stepBadge) stepBadge.textContent = `Step ${currentStep} of ${totalSteps}`;\n    if (progressBar) progressBar.style.width = `${(currentStep / totalSteps) * 100}%`;\n    // Step dots in report header\n    document.querySelectorAll('#step-dots .step-dot').forEach((d, i) => {\n      d.classList.toggle('bg-white', i < currentStep);\n      d.classList.toggle('bg-white/25', i >= currentStep);\n    });\n    if (prevBtn) prevBtn.disabled = currentStep === 1;\n    if (nextBtn) {\n      if (currentStep === totalSteps) {\n        nextBtn.innerHTML = '<span>Submit &amp; Dispatch</span><span class=\"material-symbols-outlined text-[17px]\">send</span>';\n      } else {\n        nextBtn.innerHTML = '<span>Continue</span><span class=\"material-symbols-outlined text-[17px]\">arrow_forward</span>';\n      }\n    }\n  }\n\n  if (nextBtn) {\n    nextBtn.addEventListener('click', () => {\n      if (currentStep < totalSteps) {\n        currentStep++;\n        updateStepView();\n      } else {\n        for (let i = 1; i <= totalSteps; i++) {\n          const p = document.getElementById(`step-${i}-content`);\n          if (p) p.classList.add('hidden');\n        }\n        if (navControls) navControls.classList.add('hidden');\n        if (successPanel) successPanel.classList.remove('hidden');\n        if (stepBadge) stepBadge.textContent = \"Dispatched\";\n        if (progressBar) progressBar.style.width = \"100%\";\n        document.querySelectorAll('#step-dots .step-dot').forEach(d => {\n          d.classList.add('bg-white'); d.classList.remove('bg-white/25');\n        });\n      }\n    });\n  }\n\n  if (prevBtn) {\n    prevBtn.addEventListener('click', () => {\n      if (currentStep > 1) { currentStep--; updateStepView(); }\n    });\n  }\n\n  const resetBtn = document.getElementById('reset-form-btn');\n  if (resetBtn) {\n    resetBtn.addEventListener('click', () => {\n      currentStep = 1;\n      if (successPanel) successPanel.classList.add('hidden');\n      if (navControls) navControls.classList.remove('hidden');\n      updateStepView();\n    });\n  }\n\n  // Quick action buttons switch pages\n  const heroReport = document.getElementById('open-report-hero-btn');\n  const quickReport = document.getElementById('quick-svc-report');\n  const quickCases = document.getElementById('quick-svc-cases');\n  const viewCaseBtn = document.getElementById('view-active-case-btn');\n  if (heroReport) heroReport.addEventListener('click', () => showPage('report'));\n  if (quickReport) quickReport.addEventListener('click', () => showPage('report'));\n  if (quickCases) quickCases.addEventListener('click', () => showPage('cases'));\n  if (viewCaseBtn) viewCaseBtn.addEventListener('click', () => showPage('cases'));\n\n  // Offline banner\n  const dismissBanner = document.getElementById('dismiss-banner-btn');\n  const offlineBanner = document.getElementById('offline-banner');\n  const retryBtn = document.getElementById('retry-btn');\n  const cachedCountEl = document.getElementById('cached-count');\n\n  if (dismissBanner && offlineBanner) {\n    dismissBanner.addEventListener('click', () => {\n      offlineBanner.style.transition = 'opacity .3s, transform .3s';\n      offlineBanner.style.opacity = '0';\n      offlineBanner.style.transform = 'translateY(-8px)';\n      setTimeout(() => offlineBanner.classList.add('hidden'), 300);\n    });\n  }\n\n  if (retryBtn) {\n    retryBtn.addEventListener('click', () => {\n      retryBtn.innerHTML = '<span class=\"material-symbols-outlined text-[14px] animate-spin\">sync</span><span>Checking…</span>';\n      setTimeout(() => {\n        retryBtn.innerHTML = '<span class=\"material-symbols-outlined text-[14px]\">check</span><span>Signal Active</span>';\n        retryBtn.classList.remove('bg-tertiary');\n        retryBtn.classList.add('bg-primary');\n        if (cachedCountEl) cachedCountEl.textContent = \"Synced\";\n      }, 1200);\n    });\n  }\n\n  updateStepView();\n  showPage('home');   // start on Home page\n})();\n</script>\n\n<script id=\"mobile-gps-cases\">\n(function () {\n  /* ---------- AUTO LOCATION (the app is location based) ---------- */\n  var chip = document.getElementById('geo-status');\n  var icon = document.getElementById('geo-icon');\n  var label = document.getElementById('geo-label');\n\n  function setGeo(state, text) {\n    if (label) label.textContent = text;\n    if (icon) icon.textContent = state === 'on' ? 'location_on' : state === 'off' ? 'location_off' : 'my_location';\n    if (!chip) return;\n    chip.classList.toggle('text-primary', state === 'on');\n    chip.classList.toggle('bg-primary/10', state === 'on');\n    chip.classList.toggle('text-on-surface-variant', state !== 'on');\n    chip.setAttribute('title', state === 'on' ? 'Location enabled - nearby units are accurate'\n      : state === 'off' ? 'Location blocked - allow it in browser site settings' : 'Getting your location...');\n  }\n\n  function onPos(pos) {\n    window.PASHU_GEO = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, at: Date.now() };\n    try { localStorage.setItem('pashu_geo', JSON.stringify(window.PASHU_GEO)); } catch (e) {}\n    setGeo('on', 'GPS ON');\n    try { document.dispatchEvent(new CustomEvent('pashu:geo', { detail: window.PASHU_GEO })); } catch (e) {}\n  }\n  function onErr(err) {\n    if (err && err.code === 1) setGeo('off', 'GPS blocked');\n    else setGeo('wait', 'GPS retry');\n  }\n  function ask() {\n    if (!navigator.geolocation) { setGeo('off', 'GPS n/a'); return; }\n    navigator.geolocation.getCurrentPosition(onPos, onErr,\n      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });\n  }\n\n  setGeo('wait', 'GPS...');\n\n  /* 1) auto-request the permission the moment the page loads */\n  if (navigator.permissions && navigator.permissions.query) {\n    navigator.permissions.query({ name: 'geolocation' }).then(function (st) {\n      if (st.state === 'granted') { setGeo('on', 'GPS ON'); ask(); }\n      else if (st.state === 'prompt') { ask(); }\n      else { setGeo('off', 'GPS blocked'); }\n      st.onchange = function () {\n        if (st.state === 'granted') { setGeo('on', 'GPS ON'); ask(); }\n        else if (st.state === 'denied') setGeo('off', 'GPS blocked');\n      };\n    }).catch(function () { ask(); });\n  } else { ask(); }\n\n  /* 2) browsers that only honour the prompt after a gesture - retry once */\n  var retried = false;\n  function retryOnce() {\n    if (retried) return;\n    retried = true;\n    if (!window.PASHU_GEO) ask();\n    ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { document.removeEventListener(ev, retryOnce); });\n  }\n  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) { document.addEventListener(ev, retryOnce, { passive: true }); });\n\n  /* 3) keep it fresh while the app stays open */\n  setInterval(function () { if (window.PASHU_GEO) ask(); }, 120000);\n\n  /* ---------- CASES PAGE EXTRAS ---------- */\n  var caseTimer = Date.now();\n  var refreshBtn = document.getElementById('case-refresh');\n  if (refreshBtn) {\n    refreshBtn.addEventListener('click', function () {\n      var ic = document.getElementById('case-refresh-icon');\n      var upd = document.getElementById('case-updated');\n      if (ic) {\n        ic.style.transition = 'transform .6s ease';\n        ic.style.transform = 'rotate(360deg)';\n        setTimeout(function () { ic.style.transition = 'none'; ic.style.transform = 'none'; }, 680);\n      }\n      if (upd) upd.textContent = 'Updated just now';\n      caseTimer = Date.now();\n    });\n  }\n\n  var updEl = document.getElementById('case-updated');\n  if (updEl) {\n    setInterval(function () {\n      var mins = Math.floor((Date.now() - caseTimer) / 60000);\n      updEl.textContent = mins < 1 ? 'Updated just now' : 'Updated ' + mins + ' min ago';\n    }, 30000);\n  }\n\n  var search = document.getElementById('case-search');\n  if (search) {\n    search.addEventListener('input', function () {\n      var q = search.value.trim().toLowerCase();\n      document.querySelectorAll('[data-page=\"cases\"] #tab-active .inner-box, [data-page=\"cases\"] #tab-resolved .inner-box').forEach(function (card) {\n        var hit = !q || card.textContent.toLowerCase().indexOf(q) > -1;\n        card.classList.toggle('hidden', !hit);\n      });\n    });\n  }\n\n  /* ---------- CASE NOTIFICATIONS (trigger lives on bottom-nav Cases button) ---------- */\n  var nBell = document.getElementById('nav-cases-bell');\n  var nCount = document.getElementById('nav-cases-count');\n  var nPanel = document.getElementById('case-notif-panel');\n  var nClear = document.getElementById('case-notif-clear');\n\n  function unreadCount() {\n    return document.querySelectorAll('#case-notif-list .case-notif-dot').length;\n  }\n  function syncBadge() {\n    var n = unreadCount();\n    if (nCount) nCount.textContent = String(n);\n    if (nBell) nBell.classList.toggle('hidden', n === 0);\n  }\n  function openPanel() {\n    if (!nPanel || !nPanel.classList.contains('hidden')) return;\n    nPanel.classList.remove('hidden');\n    nPanel.style.animation = 'none';\n    void nPanel.offsetWidth; /* reflow to replay the fade-in */\n    nPanel.style.animation = 'fadeUp .3s cubic-bezier(.22,1,.36,1) both';\n  }\n  if (nBell && nPanel) {\n    nBell.addEventListener('click', function (e) {\n      /* this bell sits inside the bottom-nav Cases button - stop the nav's own\n         click first, then navigate + toggle the panel manually */\n      e.stopPropagation();\n      e.preventDefault();\n      var casesNav = document.querySelector('[data-page-btn=\"cases\"]');\n      var onCases = casesNav && casesNav.classList.contains('nav-active');\n      if (!onCases) {\n        if (casesNav) casesNav.click();\n        openPanel();\n      } else {\n        /* already on Cases - tap again to collapse */\n        nPanel.classList.toggle('hidden');\n      }\n    });\n    /* each update: mark itself read on tap */\n    document.querySelectorAll('#case-notif-list .case-notif').forEach(function (item) {\n      item.addEventListener('click', function () {\n        var dot = item.querySelector('.case-notif-dot');\n        if (dot) dot.remove();\n        item.style.opacity = '.62';\n        syncBadge();\n      });\n    });\n    if (nClear) {\n      nClear.addEventListener('click', function () {\n        document.querySelectorAll('#case-notif-list .case-notif-dot').forEach(function (d) { d.remove(); });\n        document.querySelectorAll('#case-notif-list .case-notif').forEach(function (i) { i.style.opacity = '.62'; });\n        nClear.textContent = 'All caught up \\u2713';\n        syncBadge();\n      });\n    }\n    syncBadge();\n  }\n\n  /* a fresh live update arrives a few seconds after opening Cases - bell pops back */\n  var nFreshAdded = false;\n  function addFreshNotif() {\n    if (nFreshAdded || !nPanel) return;\n    var list = document.getElementById('case-notif-list');\n    if (!list) return;\n    nFreshAdded = true;\n    var el = document.createElement('button');\n    el.type = 'button';\n    el.className = 'case-notif w-full p-2.5 rounded-xl inner-box flex gap-2.5 items-start text-left hover:border-primary/40 transition-colors';\n    el.innerHTML = '<div class=\"w-8 h-8 rounded-lg bg-error-container grid place-items-center shrink-0\">' +\n      '<span class=\"material-symbols-outlined text-[16px] text-error\">bolt</span></div>' +\n      '<div class=\"min-w-0 flex-1\">' +\n      '<p class=\"text-[12.5px] font-bold text-on-surface leading-snug\">Unit 04 crossed Shyambazar Five Point</p>' +\n      '<p class=\"text-[11px] text-on-surface-variant\">Live tracking &bull; just now</p></div>' +\n      '<span class=\"w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5 case-notif-dot\"></span>';\n    el.addEventListener('click', function () {\n      var d = el.querySelector('.case-notif-dot');\n      if (d) d.remove();\n      el.style.opacity = '.62';\n      syncBadge();\n    });\n    list.insertBefore(el, list.firstChild);\n    if (nClear) nClear.textContent = 'Mark all read';\n    syncBadge();\n    if (nBell && !nBell.classList.contains('hidden')) {\n      nBell.style.transform = 'scale(1.35)';\n      setTimeout(function () { nBell.style.transition = 'transform .25s ease'; nBell.style.transform = 'scale(1)'; }, 120);\n    }\n  }\n  /* fire when the user actually visits the Cases page */\n  var casesPage = document.querySelector('[data-page=\"cases\"]');\n  if (casesPage && window.MutationObserver) {\n    new MutationObserver(function () {\n      if (!casesPage.classList.contains('hidden') && !nFreshAdded) setTimeout(addFreshNotif, 4000);\n    }).observe(casesPage, { attributes: true, attributeFilter: ['class'] });\n  }\n})();\n\n</script>\n<script id=\"report-page-enhancements\">\n(function () {\n  /* ---- 1. Step labels under the progress dots ---- */\n  var badge = document.getElementById('step-badge');\n  var labels = document.querySelectorAll('#step-labels span');\n  function syncLabels() {\n    if (!badge || !labels.length) return;\n    var m = badge.textContent.match(/Step\\s+(\\d+)/);\n    var n = m ? parseInt(m[1], 10) : 0; // 0 = dispatched/success state\n    Array.prototype.forEach.call(labels, function (l, i) {\n      l.classList.toggle('text-white', n === 0 || i === n - 1);\n    });\n  }\n  if (badge && window.MutationObserver) {\n    new MutationObserver(syncLabels).observe(badge, { childList: true, characterData: true, subtree: true });\n  }\n  syncLabels();\n\n  /* ---- 2. Real camera / gallery capture in Step 1 ---- */\n  var input = document.getElementById('evidence-input');\n  var preview = document.getElementById('preview-image');\n  var counter = document.getElementById('photo-count');\n  var capTitle = document.getElementById('capture-title');\n  var capSub = document.getElementById('capture-sub');\n  var attached = [];\n  if (input) {\n    input.addEventListener('change', function () {\n      var list = Array.prototype.slice.call(input.files || []);\n      if (!list.length) return;\n      attached = attached.concat(list).slice(0, 3);\n      if (counter) counter.textContent = attached.length + '/3 photos';\n      var last = attached[attached.length - 1];\n      if (preview && last && last.type.indexOf('image/') === 0) {\n        try { preview.src = URL.createObjectURL(last); } catch (e) {}\n      }\n      if (capTitle) capTitle.textContent = attached.length > 1 ? attached.length + ' photos attached' : 'Photo attached';\n      if (capSub) capSub.textContent = 'Geo-tag + timestamp auto-embedded';\n    });\n  }\n\n  /* ---- 3. Live coordinates in Step 4 ---- */\n  var coordP = document.querySelector('.map-grid p');\n  function fmt(v, pos, neg) { return Math.abs(v).toFixed(4) + ' ' + (v >= 0 ? pos : neg); }\n  function paintCoords(g) {\n    if (!coordP || !g) return;\n    var lat = g.lat != null ? g.lat : (g.coords ? g.coords.latitude : null);\n    var lng = g.lng != null ? g.lng : (g.coords ? g.coords.longitude : null);\n    var acc = g.acc != null ? g.acc : (g.coords ? g.coords.accuracy : null);\n    if (lat == null || lng == null) return;\n    coordP.textContent = fmt(lat, 'N', 'S') + ', ' + fmt(lng, 'E', 'W') +\n      '  Live GPS' + (acc ? ' \\u00b1 ' + Math.round(acc) + 'm' : '');\n  }\n  function stored() { try { return JSON.parse(localStorage.getItem('pashu_geo') || 'null'); } catch (e) { return null; } }\n  if (window.PASHU_GEO) paintCoords(window.PASHU_GEO);\n  else paintCoords(stored());\n  document.addEventListener('pashu:geo', function (e) { paintCoords(e.detail || window.PASHU_GEO); });\n\n  var gpsBtn = document.getElementById('refresh-gps-btn');\n  var GPS_IDLE = '<span class=\"material-symbols-outlined text-[16px]\">my_location</span> Re-capture exact GPS';\n  if (gpsBtn) {\n    gpsBtn.addEventListener('click', function () {\n      if (!navigator.geolocation) return;\n      gpsBtn.disabled = true;\n      gpsBtn.style.opacity = '.75';\n      gpsBtn.innerHTML = '<span class=\"material-symbols-outlined text-[16px]\">where_to_vote</span> Capturing GPS...';\n      navigator.geolocation.getCurrentPosition(function (p) {\n        window.PASHU_GEO = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };\n        try { localStorage.setItem('pashu_geo', JSON.stringify(window.PASHU_GEO)); } catch (e) {}\n        paintCoords(window.PASHU_GEO);\n        try { document.dispatchEvent(new CustomEvent('pashu:geo', { detail: window.PASHU_GEO })); } catch (e) {}\n        gpsBtn.innerHTML = '<span class=\"material-symbols-outlined text-[16px]\">check_circle</span> GPS captured';\n        setTimeout(function () {\n          gpsBtn.disabled = false; gpsBtn.style.opacity = ''; gpsBtn.innerHTML = GPS_IDLE;\n        }, 1600);\n      }, function () {\n        gpsBtn.disabled = false; gpsBtn.style.opacity = '';\n        gpsBtn.innerHTML = '<span class=\"material-symbols-outlined text-[16px]\">location_off</span> Location blocked - allow it in site settings';\n        setTimeout(function () { gpsBtn.innerHTML = GPS_IDLE; }, 2600);\n      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });\n    });\n  }\n\n  /* ---- 4. Reporter mobile: digits only ---- */\n  var mob = document.getElementById('reporter-mobile');\n  if (mob) {\n    mob.addEventListener('input', function () {\n      mob.value = mob.value.replace(/\\D/g, '').slice(0, 10);\n    });\n  }\n\n  /* ---- 5. Block dispatch on an invalid mobile number ---- */\n  document.addEventListener('click', function (e) {\n    if (!e.target || !e.target.closest) return;\n    if (!e.target.closest('#next-step-btn')) return;\n    var b = document.getElementById('step-badge');\n    var m = b && b.textContent.match(/Step\\s+(\\d+)/);\n    if (!m || m[1] !== '5') return;\n    var field = document.getElementById('reporter-mobile');\n    if (field && field.value.trim() && !/^[6-9]\\d{9}$/.test(field.value.trim())) {\n      e.stopImmediatePropagation();\n      e.preventDefault();\n      field.style.boxShadow = '0 0 0 2px #ba1a1a';\n      field.focus();\n      setTimeout(function () { field.style.boxShadow = ''; }, 2200);\n    }\n  }, true);\n\n  /* ---- 6. Show reporter on the success panel ---- */\n  var success = document.getElementById('step-success');\n  if (success && window.MutationObserver) {\n    new MutationObserver(function () {\n      if (success.classList.contains('hidden')) return;\n      if (success.querySelector('.reporter-note')) return;\n      var name = (document.getElementById('reporter-name') || {}).value || '';\n      var phone = (document.getElementById('reporter-mobile') || {}).value || '';\n      if (!name && !phone) return;\n      var anchor = success.querySelector('p');\n      if (!anchor) return;\n      var note = document.createElement('p');\n      note.className = 'reporter-note text-[12px] text-primary font-bold mt-1';\n      note.textContent = (name || 'You') + (phone ? ' \\u00b7 SMS updates on ' + phone : '');\n      anchor.parentNode.insertBefore(note, anchor.nextSibling);\n    }).observe(success, { attributes: true, attributeFilter: ['class'] });\n  }\n\n  /* ---- 7. Urgency / priority selector (Step 3) ---- */\n  var urgencyChips = document.querySelectorAll('.urgency-chip');\n  var ETA_TONES = { error: '#ba1a1a', secondary: '#8a4b00', primary: '#1f6f4a' };\n  var ETA_HINTS = {\n    Critical: 'Critical priority \\u2014 ambulance + on-call surgeon alerted together.',\n    High: 'High priority \\u2014 nearest unit is dispatched immediately with live tracking.',\n    Routine: 'Routine \\u2014 queued for the next free civic unit, SMS update on pickup.'\n  };\n  var curUrgency = { level: 'High', eta: 14, tone: 'secondary' };\n\n  function paintSummary() {\n    var su = document.getElementById('summary-urgency');\n    var se = document.getElementById('summary-eta');\n    var sp = document.getElementById('summary-photos');\n    var sl = document.getElementById('summary-landmark');\n    var hint = document.getElementById('urgency-hint');\n    if (su) {\n      su.textContent = curUrgency.level;\n      su.style.color = ETA_TONES[curUrgency.tone] || ETA_TONES.primary;\n    }\n    if (se) {\n      se.innerHTML = '&asymp; ' + curUrgency.eta + ' min';\n      se.style.color = ETA_TONES[curUrgency.tone] || ETA_TONES.primary;\n    }\n    if (sp) sp.textContent = (document.getElementById('photo-count') || {}).textContent || '0/3 photos';\n    if (sl) {\n      var lm = (document.getElementById('landmark-input') || {}).value || '';\n      sl.textContent = lm || 'Not specified';\n    }\n    if (hint) hint.textContent = ETA_HINTS[curUrgency.level] || ETA_HINTS.High;\n    var ok = document.getElementById('success-eta-text');\n    if (ok) {\n      ok.textContent = 'Belgharia State Mobile Vet Van acknowledged case #PS-10499. ETA \\u2248 ' +\n        curUrgency.eta + ' minutes (' + curUrgency.level + ' priority).';\n    }\n  }\n  urgencyChips.forEach(function (chip) {\n    chip.addEventListener('click', function () {\n      urgencyChips.forEach(function (c) { c.classList.remove('chip-selected'); });\n      chip.classList.add('chip-selected');\n      curUrgency = {\n        level: chip.getAttribute('data-urgency') || 'High',\n        eta: parseInt(chip.getAttribute('data-eta'), 10) || 14,\n        tone: chip.getAttribute('data-tone') || 'secondary'\n      };\n      paintSummary();\n    });\n  });\n\n  /* keep photos / landmark in the summary fresh whenever Step 5 opens */\n  var nextBtnRef = document.getElementById('next-step-btn');\n  if (nextBtnRef) nextBtnRef.addEventListener('click', paintSummary);\n  var lmField = document.getElementById('landmark-input');\n  if (lmField) lmField.addEventListener('input', paintSummary);\n  paintSummary();\n\n  /* ---- 8. Animals affected counter + age/size chips (Step 2) ---- */\n  var animalCount = 1;\n  var ageValue = '';\n  var countEl = document.getElementById('animal-count');\n  function paintAnimals() {\n    if (countEl) countEl.textContent = String(animalCount);\n    var sp = document.getElementById('summary-animals');\n    if (sp) {\n      var species = (document.getElementById('summary-species') || {}).textContent || 'Animal';\n      sp.textContent = animalCount + (animalCount > 1 ? ' animals' : '') + ' \\u00b7 ' + species;\n    }\n    var sa = document.getElementById('summary-age');\n    if (sa) sa.textContent = ageValue || 'Not specified';\n  }\n  var minus = document.getElementById('animal-minus');\n  var plus = document.getElementById('animal-plus');\n  if (minus) minus.addEventListener('click', function () {\n    animalCount = Math.max(1, animalCount - 1); paintAnimals();\n  });\n  if (plus) plus.addEventListener('click', function () {\n    animalCount = Math.min(20, animalCount + 1); paintAnimals();\n  });\n  var ageChips = document.querySelectorAll('.age-chip');\n  ageChips.forEach(function (chip) {\n    chip.addEventListener('click', function () {\n      var on = chip.classList.contains('chip-selected');\n      ageChips.forEach(function (c) { c.classList.remove('chip-selected'); });\n      if (on) { ageValue = ''; }\n      else { chip.classList.add('chip-selected'); ageValue = chip.getAttribute('data-age') || ''; }\n      paintAnimals();\n    });\n  });\n  /* species chip clicks already update #summary-species - mirror into Animals row */\n  document.querySelectorAll('.species-chip').forEach(function (chip) {\n    chip.addEventListener('click', paintAnimals);\n  });\n  paintAnimals();\n})();\n</script>\n<!-- AI ASSIST -->\n<div id=\"ai-chat-f\" class=\"ai-hidden fixed bottom-24 right-8 z-[70] w-80 sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-lg shadow-xl overflow-hidden\">\n<div class=\"bg-primary text-on-primary px-4 py-3 flex items-center gap-3 border-b-2 border-secondary\">\n<span class=\"relative shrink-0\">\n<img id=\"ai-chat-avatar-f\" alt=\"PashuSahay AI\" class=\"w-10 h-10 rounded-full object-cover ring-2 ring-white/40 bg-surface-container\" src=\"images/Icon/female_ai_help_desk.jpg\">\n<span class=\"absolute bottom-0 right-0 w-3 h-3 rounded-full bg-secondary-fixed border-2 border-primary animate-pulse\"></span>\n</span>\n<div class=\"flex-1 min-w-0\">\n<div id=\"ai-chat-name-f\" class=\"font-title-md text-title-md font-bold truncate leading-tight\">Anaya Sen AI</div>\n<div class=\"flex items-center gap-1.5 font-label-sm text-label-sm opacity-95\"><span id=\"ai-chat-role-f\" class=\"truncate\">PashuSahay Animal Medical AI</span></div>\n</div>\n<div class=\"flex items-center gap-0.5 bg-white/15 rounded-full p-0.5\">\n<button class=\"ai-sw on\" data-ai=\"0\">Female</button>\n<button class=\"ai-sw\" data-ai=\"1\">Male</button>\n</div>\n<button id=\"ai-close-f\" aria-label=\"Close chat\" class=\"w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center\"><span class=\"material-symbols-outlined text-[20px]\">close</span></button>\n</div>\n<div id=\"ai-msgs-f\" class=\"h-64 overflow-y-auto p-3 space-y-2 bg-surface\"></div>\n<div class=\"px-2.5 pt-2 flex flex-wrap gap-1.5\">\n<a data-path=\"report-an-animal\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-secondary text-on-secondary font-label-sm text-label-sm font-bold\">Report Emergency</a>\n<a data-path=\"case-records\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Track Case ID</a>\n<a href=\"tel:1962\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Call 1962</a>\n</div>\n<div class=\"p-2.5 flex gap-2\">\n<input id=\"ai-input-f\" type=\"text\" placeholder=\"Type your message…\" class=\"flex-1 min-w-0 px-3 py-2 rounded border border-outline-variant font-body-sm text-body-sm focus:outline-none\">\n<button id=\"ai-send-f\" aria-label=\"Send\" class=\"w-10 h-10 shrink-0 rounded bg-primary text-on-primary flex items-center justify-center hover:bg-primary-container transition-colors\"><span class=\"material-symbols-outlined text-[20px]\">send</span></button>\n</div>\n</div>\n<div id=\"ai-chat-m\" class=\"ai-hidden fixed bottom-24 right-8 z-[70] w-80 sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-lg shadow-xl overflow-hidden\">\n<div class=\"bg-primary text-on-primary px-4 py-3 flex items-center gap-3 border-b-2 border-secondary\">\n<span class=\"relative shrink-0\">\n<img id=\"ai-chat-avatar-m\" alt=\"PashuSahay AI\" class=\"w-10 h-10 rounded-full object-cover ring-2 ring-white/40 bg-surface-container\" src=\"images/Icon/male_ai_help_desk.png\">\n<span class=\"absolute bottom-0 right-0 w-3 h-3 rounded-full bg-secondary-fixed border-2 border-primary animate-pulse\"></span>\n</span>\n<div class=\"flex-1 min-w-0\">\n<div id=\"ai-chat-name-m\" class=\"font-title-md text-title-md font-bold truncate leading-tight\">Arjun AI</div>\n<div class=\"flex items-center gap-1.5 font-label-sm text-label-sm opacity-95\"><span id=\"ai-chat-role-m\" class=\"truncate\">PashuSahay First Aid & Rescue AI</span></div>\n</div>\n<div class=\"flex items-center gap-0.5 bg-white/15 rounded-full p-0.5\">\n<button class=\"ai-sw\" data-ai=\"0\">Female</button>\n<button class=\"ai-sw on\" data-ai=\"1\">Male</button>\n</div>\n<button id=\"ai-close-m\" aria-label=\"Close chat\" class=\"w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center\"><span class=\"material-symbols-outlined text-[20px]\">close</span></button>\n</div>\n<div id=\"ai-msgs-m\" class=\"h-64 overflow-y-auto p-3 space-y-2 bg-surface\"></div>\n<div class=\"px-2.5 pt-2 flex flex-wrap gap-1.5\">\n<a data-path=\"report-an-animal\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-secondary text-on-secondary font-label-sm text-label-sm font-bold\">Report Emergency</a>\n<a data-path=\"case-records\" href=\"#\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Track Case ID</a>\n<a href=\"tel:1962\" class=\"px-2.5 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm font-bold\">Call 1962</a>\n</div>\n<div class=\"p-2.5 flex gap-2\">\n<input id=\"ai-input-m\" type=\"text\" placeholder=\"Type your message…\" class=\"flex-1 min-w-0 px-3 py-2 rounded border border-outline-variant font-body-sm text-body-sm focus:outline-none\">\n<button id=\"ai-send-m\" aria-label=\"Send\" class=\"w-10 h-10 shrink-0 rounded bg-primary text-on-primary flex items-center justify-center hover:bg-primary-container transition-colors\"><span class=\"material-symbols-outlined text-[20px]\">send</span></button>\n</div>\n</div>\n<div id=\"ai-pill\" class=\"fixed bottom-5 right-8 z-[70] flex items-center gap-2.5 max-w-xs sm:max-w-sm\">\n<span class=\"min-w-0 ai-plain text-right\">\n<span id=\"ai-text\" class=\"block font-body-sm text-body-sm text-on-surface\">Hi! I am Anaya. Need help?</span>\n</span>\n<button id=\"ai-icon\" aria-label=\"Open AI chat\" class=\"shrink-0 cursor-pointer\">\n<img id=\"ai-avatar\" alt=\"AI assistant\" class=\"w-16 h-16 rounded-full object-cover border-2 border-primary bg-surface-container\" src=\"images/Icon/female_ai_help_desk.jpg\">\n</button>\n</div>\n<script>(function(){\n/* ---- AI: separate Female / Male chatboxes ---- */\n  var AI_PERSONAS = [\n    { img: 'images/Icon/female_ai_help_desk.jpg', name: 'Anaya Sen AI', role: 'PashuSahay Animal Medical AI', msg: 'Hello, I am Anaya Sen AI, your specialized animal medical assistant. I read attached lab reports, PDFs, TXT/CSV and DICOM metadata locally; photos are analysed only when a local vision model is available. I then help with diagnosis, species-specific doses, wound care, vaccination and zoonoses prevention.' },\n    { img: 'images/Icon/male_ai_help_desk.png', name: 'Arjun AI', role: 'PashuSahay First Aid & Rescue AI', msg: 'Hello, I am Arjun AI, your animal emergency first-aid and rescue assistant. I read attached PDFs, TXT reports and DICOM metadata locally; wound photos are analysed only when a local vision model is available. I then assess rescue urgency and guide safe handling, first aid and 1962 ambulance dispatch based only on the analysed evidence.' }\n  ];\n  var AI_SPAM = [\n    { img: 'images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Hi! I am Anaya Sen AI. Animal medical help?' },\n    { img: 'images/Icon/male_ai_help_desk.png', p: 1, msg: 'Hi! I am Arjun AI. Animal first aid?' },\n    { img: 'images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: পশু চিকিৎসা সাহায্য লাগবে?' },\n    { img: 'images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: পশু প্রাথমিক চিকিৎসা লাগবে?' },\n    { img: 'images/Icon/female_ai_help_desk.jpg', p: 0, msg: 'Anaya Sen AI: पशु चिकित्सा मदद चाहिए?' },\n    { img: 'images/Icon/male_ai_help_desk.png', p: 1, msg: 'Arjun AI: पशु प्राथमिक चिकित्सा मदद चाहिए?' }\n  ];\n  var aiSpamIdx = 0;\n  function aiSpamShow(s) {\n    var box = document.getElementById('ai-text');\n    if (!box) return;\n    box.innerHTML = '';\n    var words = s.msg.split(' ');\n    for (var k = 0; k < words.length; k++) {\n      var sp = document.createElement('span');\n      sp.className = 'ai-w';\n      sp.style.animationDelay = ((words.length - 1 - k) * 0.09) + 's';\n      sp.textContent = words[k];\n      box.appendChild(sp);\n      box.appendChild(document.createTextNode(' '));\n    }\n  }\n  function aiBoxId(i) { return i === 0 ? 'ai-chat-f' : 'ai-chat-m'; }\n  function aiAddMsg(i, text, mine) {\n    var box = document.getElementById(i === 0 ? 'ai-msgs-f' : 'ai-msgs-m');\n    var d = document.createElement('div');\n    d.className = mine ? 'ai-bubble-u' : 'ai-bubble-b';\n    if (mine) { d.textContent = text; } else { d.innerHTML = (window.pslRenderMd ? window.pslRenderMd(text) : String(text).replace(/</g, '&lt;')); }\n    box.appendChild(d);\n    box.scrollTop = box.scrollHeight;\n  }\n  function aiAnyOpen() {\n    return !document.getElementById('ai-chat-f').classList.contains('ai-hidden') ||\n      !document.getElementById('ai-chat-m').classList.contains('ai-hidden');\n  }\n  function aiOpen(i) {\n    document.getElementById('ai-chat-f').classList.toggle('ai-hidden', i !== 0);\n    document.getElementById('ai-chat-m').classList.toggle('ai-hidden', i !== 1);\n    document.getElementById('ai-pill').classList.add('chat-open');\n    var sw = document.querySelectorAll('.ai-sw');\n    Array.prototype.forEach.call(sw, function (b) {\n      b.classList.toggle('on', b.getAttribute('data-ai') === String(i));\n    });\n  }\n  function aiCloseAll() {\n    document.getElementById('ai-chat-f').classList.add('ai-hidden');\n    document.getElementById('ai-chat-m').classList.add('ai-hidden');\n    document.getElementById('ai-pill').classList.remove('chat-open');\n  }\n    function aiSendBox(i, replay) {\n    var input = document.getElementById(i === 0 ? 'ai-input-f' : 'ai-input-m');\n    var text = replay && replay.text != null ? String(replay.text) : input.value.trim();\n    var slot = i === 1 ? 1 : 0;\n    var files = replay && replay.files\n      ? replay.files.slice()\n      : ((window.pslChatAttachments && window.pslChatAttachments[slot]) ? window.pslChatAttachments[slot].slice() : []);\n    if (!text && !files.length) return;\n    var question = text || ('Please read the attached animal medical file' + (files.length > 1 ? 's' : '') + ' and advise.');\n    var shown = question + (files.length ? '\\n\\n[Attached: ' + files.map(function (f) { return f.name; }).join(', ') + ']' : '');\n    aiAddMsg(i, shown, true);\n    input.value = '';\n    if (window.pslChatAttachments) window.pslChatAttachments[slot] = [];\n    if (window.pslChatFileNotice && window.pslChatFileNotice[slot]) {\n      aiAddMsg(i, '⚠ ' + window.pslChatFileNotice[slot], false);\n      window.pslChatFileNotice[slot] = '';\n    }\n    var chips = document.querySelector('#' + (i === 0 ? 'ai-chat-f' : 'ai-chat-m') + ' .ai-attach-chips');\n    if (chips) { chips.style.display = 'none'; chips.innerHTML = ''; }\n    var box = document.getElementById(i === 0 ? 'ai-msgs-f' : 'ai-msgs-m');\n    var typing = document.createElement('div');\n    typing.className = 'ai-bubble-b';\n    typing.textContent = files.length ? 'Reading files locally...' : 'Typing...';\n    box.appendChild(typing);\n    box.scrollTop = box.scrollHeight;\n    var finish = function (reply) {\n      if (window.pslLastFileAnalysis && window.pslLastFileAnalysis.summary) {\n        var scan = document.createElement('div');\n        scan.className = 'ai-bubble-b';\n        scan.textContent = '📂 ' + window.pslLastFileAnalysis.summary;\n        box.insertBefore(scan, typing);\n      }\n      if (window.pslLastFileAnalysis && window.pslLastFileAnalysis.skipped_files && window.pslLastFileAnalysis.skipped_files.length) {\n        var skippedNote = document.createElement('div');\n        skippedNote.className = 'ai-bubble-b';\n        skippedNote.textContent = '⚠ Skipped, not analysed: ' + window.pslLastFileAnalysis.skipped_files.join('; ');\n        box.insertBefore(skippedNote, typing);\n      }\n      if (window.pslRenderMd) typing.innerHTML = window.pslRenderMd(reply); else typing.textContent = reply;\n      box.scrollTop = box.scrollHeight;\n    };\n    var fail = function (err) {\n      var detail = '';\n      if (err && (err.name === 'AbortError' || /abort/i.test(String(err)))) {\n        detail = 'Local AI took too long to answer. ';\n      } else if (err && err.message) {\n        detail = String(err.message) + ' ';\n      } else if (err) {\n        detail = String(err) + ' ';\n      }\n      typing.className = 'ai-bubble-b';\n      typing.textContent = '';\n      var msg = document.createElement('div');\n      msg.textContent = files.length\n        ? ('Attachment not analysed. ' + detail + 'No file result was produced - please retry.')\n        : ('Local AI is unavailable. ' + detail + 'Please retry.');\n      var retry = document.createElement('button');\n      retry.type = 'button';\n      retry.textContent = 'Retry';\n      retry.style.cssText = 'margin-top:8px;border:1px solid #0f5a45;background:#eef7f2;color:#0b352a;border-radius:999px;padding:5px 12px;font-size:11px;font-weight:700;cursor:pointer;';\n      retry.addEventListener('click', function () {\n        retry.disabled = true;\n        if (typing.parentNode) typing.parentNode.removeChild(typing);\n        aiSendBox(i, { text: text, files: files });\n      });\n      typing.appendChild(msg);\n      typing.appendChild(retry);\n      box.scrollTop = box.scrollHeight;\n    };\n    var askNow = function () { window.pslAskAI(question, i, files).then(finish, fail); };\n    if (typeof window.pslAskAI !== 'function') {\n      setTimeout(function () {\n        if (typeof window.pslAskAI === 'function') askNow();\n        else fail(new Error('Local AI bridge not ready'));\n      }, 1500);\n      return;\n    }\n    askNow();\n  }  var aiPill = document.getElementById('ai-pill');\n  if (aiPill) {\n    aiSpamShow(AI_SPAM[0]);\n    aiAddMsg(0, AI_PERSONAS[0].msg, false);\n    aiAddMsg(1, AI_PERSONAS[1].msg, false);\n    var aiShown = true;\n    setInterval(function () {\n      if (aiAnyOpen()) return;\n      aiShown = !aiShown;\n      if (aiShown) {\n        aiSpamIdx = (aiSpamIdx + 1) % AI_SPAM.length;\n        var step = AI_SPAM[aiSpamIdx];\n        document.getElementById('ai-avatar').src = step.img;\n        aiSpamShow(step);\n      }\n      aiPill.style.opacity = aiShown ? '1' : '0';\n      aiPill.style.pointerEvents = aiShown ? 'auto' : 'none';\n    }, 3000);\n    document.getElementById('ai-icon').addEventListener('click', function () {\n      aiOpen(AI_SPAM[aiSpamIdx].p);\n    });\n    var aiCloseIds = ['ai-close-f', 'ai-close-m'];\n    for (var ci = 0; ci < aiCloseIds.length; ci++) {\n      document.getElementById(aiCloseIds[ci]).addEventListener('click', aiCloseAll);\n    }\n    var swBtns = document.querySelectorAll('.ai-sw');\n    Array.prototype.forEach.call(swBtns, function (b) {\n      b.addEventListener('click', function () {\n        aiOpen(parseInt(b.getAttribute('data-ai'), 10));\n      });\n    });\n    var sendPairs = [['ai-send-f', 0], ['ai-send-m', 1]];\n    for (var si = 0; si < sendPairs.length; si++) {\n      (function (pair) {\n        document.getElementById(pair[0]).addEventListener('click', function () { aiSendBox(pair[1]); });\n      })(sendPairs[si]);\n    }\n    var inputPairs = [['ai-input-f', 0], ['ai-input-m', 1]];\n    for (var ii = 0; ii < inputPairs.length; ii++) {\n      (function (pair) {\n        document.getElementById(pair[0]).addEventListener('keydown', function (e) {\n          if (e.key === 'Enter') aiSendBox(pair[1]);\n        });\n      })(inputPairs[ii]);\n    }\n  }\n\n\n})();</script></body>\n</html>\n";


// Login entry points inside the embedded landing docs. A "Login" button sits
// next to each Report CTA; clicks post a message to this shell, which opens
// the login modal. The giant HTML consts above stay untouched (single source).
const LOGIN_BRIDGE_SCRIPT = `<script>
document.addEventListener("click", function(e) {
  var t = e.target.closest("[data-psl-login]");
  if (t) {
    e.preventDefault();
    var role = t.getAttribute("data-psl-role") || "Citizen";
    try {
      parent.postMessage({ type: "psl-open-login", role: role }, "*");
    } catch(_) {}
    return;
  }
  var btn = e.target.closest("button, a");
  if (btn) {
    var txt = (btn.textContent || "").trim();
    if (txt.indexOf("VETERINARY DIRECTORY") !== -1) {
      e.preventDefault();
      try {
        parent.postMessage({ type: "psl-open-login", role: "BVSc Vet" }, "*");
      } catch(_) {}
    }
  }
});
</script>`;

/* ---------------------------------------------------------------------------
 * Shared interaction bridge for the landing documents (desktop + mobile).
 * The landing pages live inside their own iframe, so the React shell cannot
 * see their clicks. This script gives every control a visible reaction:
 *   - an in-page toast (never a native alert/confirm),
 *   - real PDF downloads for the gazette / notice links,
 *   - hash-only links scroll inside the page instead of re-navigating the
 *     iframe (which used to wipe the whole landing SPA),
 *   - any control that has no handler of its own still confirms the action.
 * ------------------------------------------------------------------------- */
const LANDING_BRIDGE_SCRIPT = `
<script>
(function () {
  var STYLE_ID = 'psl-bridge-style';
  if (!document.getElementById(STYLE_ID)) {
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = '#psl-toast-stack{position:fixed;left:50%;transform:translateX(-50%);bottom:20px;z-index:2147483000;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none;width:min(92vw,440px)}#gis-toast, [class*="toast"]:not(.psl-toast) { display: none !important; opacity: 0 !important; visibility: hidden !important; } #psl-toast-stack .psl-toast{display:block !important;visibility:visible !important;background:#0b352a;color:#fff;padding:11px 16px;border-radius:12px;font-size:13px;font-weight:600;line-height:1.45;box-shadow:0 12px 30px rgba(0,0,0,.3);opacity:0;transform:translateY(10px);transition:opacity .18s ease,transform .18s ease;max-width:100%;text-align:center}#psl-toast-stack .psl-toast.show{opacity:1;transform:translateY(0)}#psl-toast-stack .psl-toast.warn{background:#8a3f1d}#psl-toast-stack .psl-toast.ok{background:#0f5a45}';
    (document.head || document.documentElement).appendChild(st);
  }

  function stack() {
    var s = document.getElementById('psl-toast-stack');
    if (!s) {
      s = document.createElement('div');
      s.id = 'psl-toast-stack';
      document.body.appendChild(s);
    }
    return s;
  }

  var lastToastText = '', lastToastAt = 0, toastTimer = null;
    window.pslToast = function (message, kind) {
      if (!message) return;
      var text = String(message);
      var now = Date.now();
      if (text === lastToastText && now - lastToastAt < 1200) return;
      lastToastText = text;
      lastToastAt = now;
      var box = stack();
      box.innerHTML = '';
      var el = document.createElement('div');
      el.className = 'psl-toast' + (kind ? ' ' + kind : '');
      el.textContent = text;
      box.appendChild(el);
      requestAnimationFrame(function () { el.classList.add('show'); });
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        el.classList.remove('show');
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 200);
      }, 2400);
    };

  /* ---- local GGUF model bridge (llama.cpp) for the Anaya / Arjun chats ---- */
  var PSL_AI_ENDPOINT = '/api/ai/chat';
  var PSL_AI_PERSONAS = ['Anaya', 'Arjun'];
  window.pslAiHistory = [[], []];
  window.pslAiRemember = function (personaIdx, role, content) {
    var slot = personaIdx === 1 ? 1 : 0;
    var list = window.pslAiHistory[slot] || (window.pslAiHistory[slot] = []);
    list.push({ role: role, content: String(content == null ? '' : content).slice(0, 2000) });
    if (list.length > 12) list.splice(0, list.length - 12);
  };
  window.pslAskAI = function (text, personaIdx, files) {
    window.pslLastFileAnalysis = null;
    var slot = personaIdx === 1 ? 1 : 0;
    var attachments = Array.isArray(files) ? files.slice(0, 6) : [];
    var note = attachments.length
      ? '\\n\\n[Attached for local reading: ' + attachments.map(function (f) { return f.name; }).join(', ') + ']'
      : '';
    var outbound = (window.pslAiHistory[slot] || []).concat([
      { role: 'user', content: String(text) + note }
    ]);
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    // Photos go through the local vision model and can legitimately take
    // longer than a text-only answer; never cut them off at 90 seconds.
    var timeoutMs = attachments.length ? 180000 : 90000;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, timeoutMs);
    var settle = function (ok, value) {
      clearTimeout(timer);
      if (!ok) throw value;
      window.pslAiRemember(slot, 'user', String(text) + note);
      window.pslAiRemember(slot, 'assistant', value);
      return value;
    };
    var loc = window.location;
    var viewWidth = window.innerWidth;
    try {
      if (window.parent && window.parent !== window) {
        loc = window.parent.location;
        viewWidth = window.parent.innerWidth;
      }
    } catch (_) {}
    var hashQuery = (loc.hash || '').split('?')[1] || '';
    var viewParam = new URLSearchParams(hashQuery).get('view') || new URLSearchParams((loc.search || '').slice(1)).get('view');
    var platform = (viewParam === 'mobile' || (!viewParam && viewWidth < 700)) ? 'mobile' : 'desktop';
    // The reply language follows the site language selector; text typed in a
    // different Indian script still overrides this on the backend.
    var siteLang = 'en';
    try { siteLang = String(localStorage.getItem('psl_lang') || 'en'); } catch (_) { siteLang = 'en'; }
    return fetch(PSL_AI_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        persona: PSL_AI_PERSONAS[slot],
        language: siteLang,
        messages: outbound,
        attachments: attachments,
        platform: platform
      }),
      signal: controller ? controller.signal : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('AI request failed with HTTP ' + r.status);
      return r.json();
    }).then(function (data) {
      var reply = data && data.reply ? String(data.reply).trim() : '';
      if (!reply) throw new Error('AI returned an empty reply');
      window.pslLastFileAnalysis = data && data.file_analysis ? data.file_analysis : null;
      return settle(true, reply);
    }, function (err) {
      return settle(false, err);
    });
  };

  /* ---- local voice playback for the embedded Anaya / Arjun chats ---- */
  var PSL_VOICE_KEY = 'psl_ai_voice';
  var PSL_SPEED_KEY = 'psl_ai_voice_speed';
  var PSL_TONE_KEY = 'psl_ai_voice_tone';
  var PSL_SPEEDS = [0.75, 1, 1.25, 1.5];
  var PSL_TONES = [
    { id: 'friendly', label: 'বন্ধুত্বপূর্ণ / Friendly', gender: 'female' },
    { id: 'female', label: 'মেয়ে / Female', gender: 'female' },
    { id: 'male', label: 'পুরুষ / Male', gender: 'male' },
    { id: 'professional', label: 'পেশাদার / Professional', gender: 'female' },
    { id: 'calm', label: 'শান্ত / Calm', gender: 'female' },
    { id: 'elder', label: 'সম্মানজনক / Elder', gender: 'male' },
    { id: 'child', label: 'শিশু-বান্ধব / Child', gender: 'female' },
    { id: 'energetic', label: 'উৎসাহী / Energetic', gender: 'male' }
  ];
  var pslVoiceRun = 0;
  var pslVoiceAudio = null;
  var pslVoiceUrl = '';
  var pslVoiceBubble = null;
  var pslVoiceBtn = null;
  var pslVoiceAutoAt = Date.now() + 2500;
  var pslMicController = null;

  function pslVoiceSpeed() {
    try {
      var value = Number(localStorage.getItem(PSL_SPEED_KEY));
      if (PSL_SPEEDS.indexOf(value) !== -1) return value;
    } catch (e) { /* private mode */ }
    return 1;
  }

  function pslVoiceTone() {
    return 'friendly';
  }

  function pslToneList() {
    return (window.__pslTones && window.__pslTones.length) ? window.__pslTones : PSL_TONES;
  }

  /* One short audition line per language. Changing the Voice dropdown (or
     pressing Test) speaks this line with the selected tone, so the different
     voices can be heard immediately in whichever Indian language the visitor
     is using. Everything is rendered on this device. */
  var PSL_TONE_SAMPLE = {
    en: 'Hello! I am your animal care assistant. This is how I sound.',
    as: 'নমস্কাৰ! মই আপোনাৰ পশুৰ যত্নত সহায়ক। এইটো মোৰ কণ্ঠ।',
    bn: 'নমস্কাৰ! আমি আপোনাৰ পশুৰ যত্নত সহায়ক। এইটো মোৰ কণ্ঠস্বৰ।',
    brx: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
    doi: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
    gu: 'નમસ્તે! હું તમારા પશુની સંભાળમાં સહાયક છું. આ મારો અવાજ છે.',
    hi: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
    kn: 'ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಪ್ರಾಣಿಯ ಆರೈಕೆಯಲ್ಲಿ ಸಹಾಯಕ. ಇದು ನನ್ನ ಧ್ವನಿ.',
    kok: 'नमस्कार! हांव तुमच्या जनावराच्या काळजीत आदार करतलों. ही म्हजी आवाज.',
    ks: 'سلام! میں آپ کے جانور کی دیکھ بھال میں مددگار ہوں۔ یہ میری آواز ہے۔',
    mai: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
    ml: 'നമസ്കാരം! ഞാൻ നിങ്ങളുടെ മൃഗത്തിന്റെ പരിചരണത്തിൽ സഹായകനാണ്. ഇത് എന്റെ ശബ്ദമാണ്.',
    mni: 'নমস্কাৰ! মই আপোনাৰ পশুৰ যত্নত সহায়ক। এইটো মোৰ কণ্ঠ।',
    mr: 'नमस्कार! मी तुमच्या प्राण्याच्या काळजीत मदत करतो. हा माझा आवाज आहे.',
    ne: 'नमस्ते! म तपाईंको पशुको हेरचाहमा सहयोगी हुँ। यो मेरो आवाज हो।',
    or: 'ନମସ୍କାର! ମୁଁ ଆପଣଙ୍କ ପଶୁର ଯତ୍ନରେ ସହାୟକ। ଏହା ମୋର ସ୍ୱର।',
    pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡੇ ਪਸ਼ੂ ਦੀ ਦੇਖਭਾਲ ਵਿੱਚ ਸਹਾਇਕ ਹਾਂ। ਇਹ ਮੇਰੀ ਆਵਾਜ਼ ਹੈ।',
    sa: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
    sat: 'नमस्ते! मैं आपके पशु की देखभाल में सहायक हूँ। यह मेरी आवाज़ है।',
    sd: 'سلام! مان توهان جي جانور جي سنڀال ۾ مددگار آهيان. هي منهنجي آواز آهي.',
    ta: 'வணக்கம்! நான் உங்கள் விலங்கின் பராமரிப்பில் உதவுபவன். இது என் குரல்.',
    te: 'నమస్కారం! నేను మీ జంతువు సంరక్షణలో సహాయకుడిని. ఇది నా స్వరం.',
    ur: 'سلام! میں آپ کے جانور کی دیکھ بھال میں مددگار ہوں۔ یہ میری آواز ہے।'
  };

  function pslVoiceSample() {
    var code = '';
    try { code = String(document.documentElement.lang || '').toLowerCase(); } catch (e) { code = ''; }
    if (!code) {
      try { code = String(localStorage.getItem('psl_lang') || '').toLowerCase(); } catch (e) { code = ''; }
    }
    return PSL_TONE_SAMPLE[code] || PSL_TONE_SAMPLE.bn;
  }

  function pslPreviewTone(button) {
    pslSpeakText(pslVoiceSample(), 'Anaya', null, button || null);
  }

  /* Tone profiles come from AI/tone_ai_voice/tone.json plus the bundled demo
     samples via the local backend. Fallback mirrors the same pitch values. */
  var PSL_FALLBACK_TONE = {
    Anaya: { pitch: 1.25, rate: 0.96, volume: 0.96, gender: 'female' },
    Arjun: { pitch: 1.41, rate: 0.98, volume: 1.00, gender: 'male' },
    female: { pitch: 1.25, rate: 0.96, volume: 0.96, gender: 'female' },
    male: { pitch: 1.41, rate: 0.98, volume: 1.00, gender: 'male' },
    professional: { pitch: 1.25, rate: 0.99, volume: 1.00, gender: 'female' },
    friendly: { pitch: 1.28, rate: 0.98, volume: 0.98, gender: 'female' },
    calm: { pitch: 1.22, rate: 0.85, volume: 0.92, gender: 'female' },
    elder: { pitch: 1.15, rate: 0.84, volume: 1.00, gender: 'male' },
    child: { pitch: 1.48, rate: 0.92, volume: 1.00, gender: 'female' },
    energetic: { pitch: 1.45, rate: 1.06, volume: 1.00, gender: 'male' }
  };
  var pslToneProfiles = null;
  var pslToneProfilesKey = null;

  function pslToneBase(key, toneId) {
    if (toneId && PSL_FALLBACK_TONE[toneId]) return PSL_FALLBACK_TONE[toneId];
    return PSL_FALLBACK_TONE[key];
  }

  function pslToneFor(persona) {
    var key = persona === 'Arjun' ? 'Arjun' : 'Anaya';
    var toneId = pslVoiceTone();
    var fallback = pslToneBase(key, toneId);
    var p = (pslToneProfiles && pslToneProfiles[key]) ? pslToneProfiles[key] : fallback;
    function num(v, fb) { var n = Number(v); return isFinite(n) ? n : fb; }
    var speed = pslVoiceSpeed();
    return {
      pitch: num(p.pitch, fallback.pitch),
      rate: Math.max(0.5, Math.min(2, num(p.rate, fallback.rate) * speed)),
      volume: num(p.volume, fallback.volume),
      // Only explicit Male/Female tones change the voice; style tones keep the
      // persona's own gender (Anaya female, Arjun male).
      gender: (toneId === 'male' || toneId === 'female') ? toneId : (key === 'Arjun' ? 'male' : 'female')
    };
  }

  function pslLoadToneProfiles(lang) {
    var toneId = pslVoiceTone();
    var langCode = lang || 'en';
    var key = toneId + '|' + langCode;
    if (pslToneProfiles && pslToneProfilesKey === key) return;
    var query = '?tone=' + encodeURIComponent(toneId)
      + '&lang=' + encodeURIComponent(langCode)
      + '&speed=' + encodeURIComponent(pslVoiceSpeed());
    fetch('/api/speech/tone' + query).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (d) {
      if (d && d.profiles) {
        pslToneProfiles = d.profiles;
        pslToneProfilesKey = key;
      }
      if (d && d.tones && d.tones.length) {
        window.__pslTones = d.tones.slice();
        pslSyncToneControls();
      }
    }).catch(function () { /* fallback stays active */ });
  }

  function pslListenLabel(playing) {
    var icon = playing
      ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>'
      : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7"/><path d="M18 6a8 8 0 010 12"/></svg>';
    return icon;
  }

  /* ---- reply download (CSV / PDF / DOC / TXT / JSON / HL7) ---- */
  var PSL_DL_ROLES = { 'Anaya Sen AI': 'Clinical Veterinary AI', 'Arjun AI': 'Animal First Aid & Rescue AI' };
  var PSL_DL_DISCLAIMER = 'AI-assisted guidance generated locally on this device. Not a substitute for a licensed veterinarian. In an emergency, call the PashuSahay helpline 1962.';
  var PSL_DL_MARK = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';

  function pslEscapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function pslReplyStamp() {
    var d = new Date();
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    return '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes());
  }

  function pslDownloadBase(persona) {
    var slug = String(persona || 'assistant').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'assistant';
    return 'pashusahay-' + slug + '-reply-' + pslReplyStamp();
  }

  function pslReplyMeta(persona) {
    var d = new Date();
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    var stamp = '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate());
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var code = '';
    for (var i = 0; i < 4; i += 1) code += chars.charAt(Math.floor(Math.random() * chars.length));
    return {
      persona: String(persona || 'PashuSahay AI'),
      role: PSL_DL_ROLES[persona] || 'Local Animal Medical AI',
      id: 'PS-' + stamp + '-' + code,
      pretty: d.toLocaleString(),
      iso: d.toISOString(),
      hl7: stamp + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()),
      disclaimer: PSL_DL_DISCLAIMER
    };
  }

  function pslReplyBlocks(text) {
    var lines = String(text || '').replace(/\\r\\n?/g, '\\n').split('\\n');
    var blocks = [];
    var active = null;
    for (var i = 0; i < lines.length; i += 1) {
      var raw = lines[i];
      var line = raw.replace(/^\\s+|\\s+$/g, '');
      if (!line) { active = null; continue; }
      if (line.indexOf('### ') === 0) { active = null; blocks.push({ type: 'h3', text: line.slice(4) }); continue; }
      if (line.indexOf('## ') === 0) { active = null; blocks.push({ type: 'h2', text: line.slice(3) }); continue; }
      if (line.indexOf('# ') === 0) { active = null; blocks.push({ type: 'h1', text: line.slice(2) }); continue; }
      if (line.indexOf('- ') === 0 || line.indexOf('* ') === 0) {
        if (!active || active.type !== 'ul') { active = { type: 'ul', items: [] }; blocks.push(active); }
        active.items.push(line.slice(2)); continue;
      }
      var m = /^(\\d{1,2})[.)]\\s+(.*)$/.exec(line);
      if (m) {
        if (!active || active.type !== 'ol') { active = { type: 'ol', items: [] }; blocks.push(active); }
        active.items.push(m[2]); continue;
      }
      active = null;
      blocks.push({ type: 'p', text: line });
    }
    return blocks;
  }

  function pslPlainInline(value) { return String(value || '').replace(/\\*\\*(.+?)\\*\\*/g, '$1'); }
  function pslHtmlInline(value) { return pslEscapeHtml(value).replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>'); }
  function pslBlocksHtml(blocks) {
    var out = '';
    for (var i = 0; i < blocks.length; i += 1) {
      var b = blocks[i];
      if (b.type === 'ul' || b.type === 'ol') {
        out += '<' + b.type + '>';
        for (var j = 0; j < b.items.length; j += 1) out += '<li>' + pslHtmlInline(b.items[j]) + '</li>';
        out += '</' + b.type + '>';
      } else if (b.type === 'p') out += '<p>' + pslHtmlInline(b.text) + '</p>';
      else out += '<' + b.type + '>' + pslHtmlInline(b.text) + '</' + b.type + '>';
    }
    return out;
  }

  function pslWrapLines(value, width) {
    var words = String(value || '').split(/\\s+/);
    var filtered = [];
    for (var i = 0; i < words.length; i += 1) if (words[i]) filtered.push(words[i]);
    if (!filtered.length) return [''];
    var out = [];
    var cur = '';
    for (var k = 0; k < filtered.length; k += 1) {
      var w = filtered[k];
      if (!cur) cur = w;
      else if (cur.length + 1 + w.length <= width) cur += ' ' + w;
      else { out.push(cur); cur = w; }
    }
    out.push(cur);
    return out;
  }

  function pslMetaCells(meta) {
    return [['Assistant', meta.persona], ['Role', meta.role], ['Report ID', meta.id], ['Source', 'Local AI · on this device']];
  }

  function pslPdfDoc(meta, blocks) {
    var cells = pslMetaCells(meta);
    var mhtml = '';
    for (var i = 0; i < cells.length; i += 1) mhtml += '<div><span>' + pslEscapeHtml(cells[i][0]) + '</span><b>' + pslEscapeHtml(cells[i][1]) + '</b></div>';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + pslEscapeHtml(meta.persona) + ' - PashuSahay clinical reply</title><style>'
      + '*,*::before,*::after{box-sizing:border-box}@page{size:A4;margin:14mm}'
      + 'body{margin:0;background:#fff;color:#16211d;font-family:"Segoe UI",Inter,Arial,sans-serif;font-size:12px;line-height:1.62;-webkit-print-color-adjust:exact;print-color-adjust:exact}'
      + '.sheet{max-width:780px;margin:0 auto;padding:26px 30px 34px}'
      + '.top{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding-bottom:14px;border-bottom:3px solid #0f4a3c}'
      + '.brand{display:flex;align-items:center;gap:12px}.mark{width:44px;height:44px;border-radius:13px;background:linear-gradient(135deg,#0f4a3c,#1d6b52);display:flex;align-items:center;justify-content:center;color:#fff;flex:0 0 44px}'
      + '.brand h1{margin:0;font-size:19px;letter-spacing:-.3px;color:#0b352a}.brand p{margin:2px 0 0;font-size:8.5px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#6b7f78}'
      + '.right{text-align:right}.chip{display:inline-block;background:#e6f3ec;color:#0f4a3c;font-size:8.5px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;padding:5px 11px;border-radius:999px}'
      + '.right time{display:block;margin-top:6px;font-size:10px;font-weight:600;color:#6b7f78}'
      + '.meta{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;margin:16px 0 4px}'
      + '.meta div{min-width:0;background:#f4faf6;border:1px solid #e2efe8;border-radius:10px;padding:8px 10px}'
      + '.meta span{display:block;font-size:7.5px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:#7c8f88}'
      + '.meta b{display:block;margin-top:2px;font-size:10.5px;color:#0b352a;word-break:break-word}'
      + '.section{display:flex;align-items:center;gap:8px;margin:20px 0 8px;font-size:8.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#0f4a3c}'
      + '.section::after{content:"";flex:1 1 auto;height:1px;background:#e2efe8}'
      + '.body p{margin:0 0 9px}.body h1,.body h2,.body h3{margin:14px 0 6px;color:#0b352a;line-height:1.3}'
      + '.body h1{font-size:15px}.body h2{font-size:13.5px}.body h3{font-size:12.5px}.body ul,.body ol{margin:4px 0 10px 18px;padding:0}.body li{margin:3px 0}.body strong{color:#0b352a}'
      + '.note{margin-top:18px;padding:10px 12px;border-left:4px solid #d97706;background:#fffaeb;border-radius:8px;font-size:10px;line-height:1.55;color:#7a4a08}'
      + '.note b{display:block;margin-bottom:2px;font-size:8px;letter-spacing:.1em;text-transform:uppercase;color:#b54708}'
      + '.foot{display:flex;justify-content:space-between;gap:12px;margin-top:22px;padding-top:9px;border-top:1px solid #e2efe8;font-size:8px;color:#8a9a94}'
      + '@media print{.sheet{max-width:none;padding:0}body{font-size:11px}}</style></head><body><div class="sheet">'
      + '<div class="top"><div class="brand"><div class="mark">' + PSL_DL_MARK + '</div><div><h1>PashuSahay</h1><p>Digital Animal Welfare &amp; Emergency Response</p></div></div>'
      + '<div class="right"><span class="chip">Clinical reply</span><time>' + pslEscapeHtml(meta.pretty) + '</time></div></div>'
      + '<div class="meta">' + mhtml + '</div><div class="section">Reply · ' + pslEscapeHtml(meta.persona) + '</div>'
      + '<div class="body">' + pslBlocksHtml(blocks) + '</div>'
      + '<div class="note"><b>Medical disclaimer</b>' + pslEscapeHtml(meta.disclaimer) + '</div>'
      + '<div class="foot"><span>PashuSahay · ' + pslEscapeHtml(meta.id) + '</span><span>Generated on this device · not uploaded</span></div></div></body></html>';
  }

  function pslWordDoc(meta, blocks) {
    var cells = pslMetaCells(meta);
    var mhtml = '';
    for (var i = 0; i < cells.length; i += 1) mhtml += '<td><div class="lbl">' + pslEscapeHtml(cells[i][0]) + '</div><div class="val">' + pslEscapeHtml(cells[i][1]) + '</div></td>';
    return '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">'
      + '<head><meta charset="utf-8"><title>' + pslEscapeHtml(meta.persona) + ' - PashuSahay clinical reply</title><style>'
      + '@page{size:A4;margin:1.9cm}body{font-family:"Segoe UI",Arial,sans-serif;font-size:10.5pt;line-height:1.6;color:#16211d}p{margin:0 0 8pt}'
      + '.header{width:100%;border-collapse:collapse}.header td{padding:0 0 10pt;vertical-align:middle}.brand{font-size:20pt;font-weight:bold;color:#0b352a;margin:0}'
      + '.tag{font-size:7.5pt;font-weight:bold;letter-spacing:1.6pt;text-transform:uppercase;color:#6b7f78;margin:2pt 0 0}.chip{background:#e6f3ec;color:#0f4a3c;font-size:8pt;font-weight:bold;letter-spacing:1pt;padding:4pt 10pt;border-radius:10pt}'
      + '.date{font-size:8.5pt;color:#6b7f78;margin:4pt 0 0}.rule{border:none;border-top:2.5pt solid #0f4a3c;margin:0 0 12pt}'
      + 'table.meta{width:100%;border-collapse:separate;border-spacing:5pt 0;margin:0 0 12pt}table.meta td{width:25%;background:#f4faf6;border:1pt solid #e2efe8;border-radius:6pt;padding:6pt 8pt;vertical-align:top}'
      + '.lbl{font-size:6.5pt;font-weight:bold;letter-spacing:1pt;text-transform:uppercase;color:#7c8f88}.val{font-size:9.5pt;font-weight:bold;color:#0b352a;margin-top:2pt}'
      + '.section{font-size:8pt;font-weight:bold;letter-spacing:2pt;text-transform:uppercase;color:#0f4a3c;border-bottom:1pt solid #e2efe8;padding-bottom:3pt;margin:14pt 0 8pt}'
      + '.body h1{font-size:14pt;color:#0b352a;margin:10pt 0 4pt}.body h2{font-size:12.5pt;color:#0b352a;margin:8pt 0 4pt}.body h3{font-size:11.5pt;color:#0b352a;margin:8pt 0 3pt}'
      + '.body ul,.body ol{margin:2pt 0 8pt 16pt;padding:0}.body li{margin:2pt 0}.body strong{color:#0b352a}'
      + '.note{background:#fffaeb;border-left:3pt solid #d97706;padding:8pt 10pt;font-size:8.5pt;line-height:1.5;color:#7a4a08;margin-top:14pt}'
      + '.note b{display:block;font-size:7pt;letter-spacing:1pt;text-transform:uppercase;color:#b54708;margin-bottom:2pt}'
      + '.foot{border-top:1pt solid #e2efe8;padding-top:6pt;margin-top:16pt;font-size:7.5pt;color:#8a9a94}</style></head><body>'
      + '<table class="header"><tr><td><p class="brand">PashuSahay</p><p class="tag">Digital Animal Welfare &amp; Emergency Response</p></td>'
      + '<td align="right"><span class="chip">CLINICAL REPLY</span><p class="date">' + pslEscapeHtml(meta.pretty) + '</p></td></tr></table><hr class="rule">'
      + '<table class="meta"><tr>' + mhtml + '</tr></table><div class="section">Reply · ' + pslEscapeHtml(meta.persona) + '</div>'
      + '<div class="body">' + pslBlocksHtml(blocks) + '</div><div class="note"><b>Medical disclaimer</b>' + pslEscapeHtml(meta.disclaimer) + '</div>'
      + '<p class="foot">PashuSahay · ' + pslEscapeHtml(meta.id) + ' · Generated on this device · nothing uploaded</p></body></html>';
  }

  function pslTxtDoc(meta, blocks) {
    var nl = String.fromCharCode(13, 10);
    var wide = ''; for (var wi = 0; wi < 86; wi += 1) wide += '=';
    var thin = ''; for (var ti = 0; ti < 86; ti += 1) thin += '-';
    var out = [wide, '  PASHUSAHAY  |  CLINICAL REPLY', '  Digital Animal Welfare & Emergency Response Platform', wide,
      '  Report ID  : ' + meta.id, '  Assistant  : ' + meta.persona, '  Role       : ' + meta.role,
      '  Generated  : ' + meta.pretty, '  Source     : Local AI (on this device)', thin, ''];
    for (var i = 0; i < blocks.length; i += 1) {
      var b = blocks[i];
      if (b.type === 'h1' || b.type === 'h2' || b.type === 'h3') {
        var title = pslPlainInline(b.text);
        var ud = ''; for (var u = 0; u < Math.min(82, title.length + 4); u += 1) ud += '-';
        out.push('', '  ' + title.toUpperCase(), '  ' + ud); continue;
      }
      if (b.type === 'ul') {
        for (var j = 0; j < b.items.length; j += 1) { var wl = pslWrapLines(pslPlainInline(b.items[j]), 80); for (var k = 0; k < wl.length; k += 1) out.push('  ' + (k === 0 ? '- ' : '  ') + wl[k]); }
        out.push(''); continue;
      }
      if (b.type === 'ol') {
        for (var n = 0; n < b.items.length; n += 1) { var px = (n + 1) + '. '; var wl2 = pslWrapLines(pslPlainInline(b.items[n]), 80 - px.length); for (var m = 0; m < wl2.length; m += 1) { var pad = ''; if (m > 0) { for (var sp = 0; sp < px.length; sp += 1) pad += ' '; } out.push('  ' + (m === 0 ? px : pad) + wl2[m]); } }
        out.push(''); continue;
      }
      var pl = pslWrapLines(pslPlainInline(b.text), 82); for (var p = 0; p < pl.length; p += 1) out.push('  ' + pl[p]);
      out.push('');
    }
    out.push(thin, '  MEDICAL DISCLAIMER');
    var dl = pslWrapLines(meta.disclaimer, 80); for (var d = 0; d < dl.length; d += 1) out.push('  ' + dl[d]);
    out.push(wide, '');
    return out.join(nl);
  }

  function pslCsvDoc(meta, reply) {
    var nl = String.fromCharCode(13, 10);
    function cell(v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }
    var rows = [['Field', 'Value'], ['Report ID', meta.id], ['Assistant', meta.persona], ['Role', meta.role], ['Generated At', meta.pretty], ['Source', 'Local AI (on this device)'], ['Formats Available', 'PDF, CSV, DOC, TXT, JSON, HL7'], ['Reply', reply], ['Medical Disclaimer', meta.disclaimer]];
    var out = '';
    for (var i = 0; i < rows.length; i += 1) out += cell(rows[i][0]) + ',' + cell(rows[i][1]) + nl;
    return String.fromCharCode(65279) + out;
  }

  function pslJsonDoc(meta, reply, blocks) {
    var b2 = [];
    for (var i = 0; i < blocks.length; i += 1) {
      var b = blocks[i];
      if (b.type === 'ul' || b.type === 'ol') b2.push({ type: b.type, items: b.items });
      else b2.push({ type: b.type, text: b.text });
    }
    return JSON.stringify({ schema: 'pashusahay.reply/1.0', application: 'PashuSahay', report_id: meta.id, assistant: { name: meta.persona, role: meta.role, engine: 'local-ai', location: 'on-device' }, generated_at: meta.iso, formats_available: ['PDF', 'CSV', 'DOC', 'TXT', 'JSON', 'HL7'], content: { text: reply, blocks: b2 }, disclaimer: meta.disclaimer }, null, 2) + '\\n';
  }

  function pslHl7Doc(meta, reply) {
    var nl = String.fromCharCode(13, 10);
    var bs = String.fromCharCode(92);
    function esc(v) { return String(v == null ? '' : v).split(bs).join(bs + 'E' + bs).split('|').join(bs + 'F' + bs).split('^').join(bs + 'S' + bs).split('&').join(bs + 'T' + bs).split('~').join(bs + 'R' + bs); }
    var msgId = meta.id.replace(/-/g, '');
    var segs = ['MSH|^~' + bs + '&|PASHUSAHAY|LOCAL|CLINIC|LOCAL|' + meta.hl7 + '||ORU^R01|' + msgId + '|P|2.5', 'PID|1||ANIMAL', 'OBR|1||' + msgId + '|AIREPLY^AI CLINICAL REPLY|||' + meta.hl7, 'NTE|1||' + esc(meta.persona + ' - ' + meta.role)];
    var obx = 1;
    var rawLines = String(reply || '').replace(/\\r\\n?/g, '\\n').split('\\n');
    for (var i = 0; i < rawLines.length; i += 1) {
      var line = rawLines[i].replace(/^\\s+|\\s+$/g, '');
      if (!line) continue;
      var wl = pslWrapLines(line, 78);
      for (var j = 0; j < wl.length; j += 1) { segs.push('OBX|' + obx + '|TX|AIREPLY^REPLY||' + esc(wl[j]) + '||||||F'); obx += 1; }
    }
    segs.push('NTE|2||' + esc(meta.disclaimer));
    return segs.join(nl) + nl;
  }

  function pslSaveBlob(filename, mime, content) {
    try {
      var blob = new Blob([content], { type: mime + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1500);
    } catch (e) {
      if (window.pslToast) window.pslToast('Download failed on this device.', 'warn');
    }
  }

  function pslDownloadReply(format, text, persona) {
    var reply = String(text || '');
    var base = pslDownloadBase(persona);
    var meta = pslReplyMeta(persona);
    var blocks = pslReplyBlocks(reply);

    if (format === 'pdf') {
      var win = window.open('', '_blank', 'width=880,height=960');
      if (!win) {
        if (window.pslToast) window.pslToast('Allow pop-ups to save this reply as PDF.', 'warn');
        return;
      }
      win.document.write(pslPdfDoc(meta, blocks));
      win.document.close();
      win.focus();
      setTimeout(function () { try { win.print(); } catch (e) { /* ignore */ } }, 400);
      return;
    }

    if (format === 'csv') { pslSaveBlob(base + '.csv', 'text/csv', pslCsvDoc(meta, reply)); return; }
    if (format === 'doc') { pslSaveBlob(base + '.doc', 'application/msword', pslWordDoc(meta, blocks)); return; }
    if (format === 'json') { pslSaveBlob(base + '.json', 'application/json', pslJsonDoc(meta, reply, blocks)); return; }
    if (format === 'hl7') { pslSaveBlob(base + '.hl7', 'text/plain', pslHl7Doc(meta, reply)); return; }
    pslSaveBlob(base + '.txt', 'text/plain', pslTxtDoc(meta, blocks));
  }

  function pslCloseDownloadMenu() {
    var menu = document.getElementById('psl-dl-menu');
    if (menu && menu.parentNode) menu.parentNode.removeChild(menu);
    var backdrop = document.getElementById('psl-dl-backdrop');
    if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
  }

  var PSL_DL_FORMATS = [
    {
      id: 'pdf', label: 'PDF document', hint: 'Print or share', ext: '.pdf',
      color: '#B42318', tint: '#FEF3F2',
      icon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>'
    },
    {
      id: 'csv', label: 'CSV spreadsheet', hint: 'Rows and columns', ext: '.csv',
      color: '#067647', tint: '#ECFDF3',
      icon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/></svg>'
    },
    {
      id: 'doc', label: 'Word document', hint: 'Editable report', ext: '.doc',
      color: '#175CD3', tint: '#EFF8FF',
      icon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>'
    },
    {
      id: 'txt', label: 'Plain text', hint: 'Read anywhere', ext: '.txt',
      color: '#475467', tint: '#F2F4F7',
      icon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>'
    },
    {
      id: 'json', label: 'Medical JSON', hint: 'Structured record', ext: '.json',
      color: '#B54708', tint: '#FFFAEB',
      icon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5 4 12l5 7M15 5l5 7-5 7"/></svg>'
    },
    {
      id: 'hl7', label: 'HL7 clinical', hint: 'Clinic hand-off', ext: '.hl7',
      color: '#6941C6', tint: '#F4F3FF',
      icon: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h3.5L9 5l3.5 14L15 12h6"/></svg>'
    }
  ];

  function pslOpenDownloadMenu(anchor, text, slot) {
    pslCloseDownloadMenu();
    var persona = slot === 1 ? 'Arjun AI' : 'Anaya Sen AI';
    var rect = anchor.getBoundingClientRect();
    var menuW = 256;
    var vw = window.innerWidth || 1024;
    var vh = window.innerHeight || 768;
    var left = Math.max(8, Math.min(rect.right - menuW, vw - menuW - 8));

    var backdrop = document.createElement('div');
    backdrop.id = 'psl-dl-backdrop';
    backdrop.style.cssText = 'position:fixed;inset:0;z-index:99998;background:transparent;';
    backdrop.addEventListener('click', pslCloseDownloadMenu);

    var menu = document.createElement('div');
    menu.id = 'psl-dl-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Download this reply');
    menu.style.cssText = 'position:fixed;z-index:99999;left:' + left + 'px;top:0;width:' + menuW + 'px;box-sizing:border-box;background:#fff;border:1px solid #cfe6dc;border-radius:16px;padding:6px;box-shadow:0 20px 48px -14px rgba(15,74,60,.38);overflow:hidden;max-height:' + Math.max(220, vh - 16) + 'px;overflow-y:auto;font-family:Segoe UI,Arial,sans-serif;visibility:hidden;';

    var head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;gap:10px;padding:6px 8px 8px;';
    var tile = document.createElement('span');
    tile.style.cssText = 'display:grid;place-items:center;width:32px;height:32px;flex:0 0 32px;border-radius:12px;background:linear-gradient(135deg,#0f4a3c,#1d6b52);color:#fff;box-shadow:0 6px 14px -6px rgba(15,74,60,.8);';
    tile.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>';
    var headText = document.createElement('span');
    headText.style.cssText = 'display:flex;flex-direction:column;flex:1 1 auto;min-width:0;line-height:1.2;';
    var headTitle = document.createElement('span');
    headTitle.style.cssText = 'font-size:11.5px;font-weight:800;color:#0b352a;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    headTitle.textContent = 'Save this reply';
    var headSub = document.createElement('span');
    headSub.style.cssText = 'font-size:9px;font-weight:600;color:#7c8f88;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
    headSub.textContent = persona + ' · 6 formats';
    headText.appendChild(headTitle);
    headText.appendChild(headSub);
    var local = document.createElement('span');
    local.style.cssText = 'flex:0 0 auto;border-radius:999px;background:#e6f3ec;color:#0f4a3c;font-size:7.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:2px 6px;';
    local.textContent = 'Local';
    head.appendChild(tile);
    head.appendChild(headText);
    head.appendChild(local);
    menu.appendChild(head);

    var rule = document.createElement('div');
    rule.style.cssText = 'height:1px;background:#edf3ef;margin:0 8px 4px;';
    menu.appendChild(rule);

    var list = document.createElement('div');
    list.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
    PSL_DL_FORMATS.forEach(function (fmt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.style.cssText = 'display:flex;align-items:center;gap:10px;width:100%;padding:6px 8px;border:0;background:transparent;border-radius:10px;text-align:left;cursor:pointer;font-family:inherit;';
      var itile = document.createElement('span');
      itile.style.cssText = 'display:grid;place-items:center;width:28px;height:28px;flex:0 0 28px;border-radius:9px;background:' + fmt.tint + ';color:' + fmt.color + ';box-shadow:inset 0 0 0 1px rgba(0,0,0,.04);';
      itile.innerHTML = fmt.icon;
      var txt = document.createElement('span');
      txt.style.cssText = 'display:flex;flex-direction:column;flex:1 1 auto;min-width:0;line-height:1.2;';
      var lab = document.createElement('span');
      lab.style.cssText = 'font-size:11.5px;font-weight:700;color:#16211d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      lab.textContent = fmt.label;
      var hint = document.createElement('span');
      hint.style.cssText = 'font-size:8.5px;font-weight:600;color:#8a9a94;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      hint.textContent = fmt.hint;
      txt.appendChild(lab);
      txt.appendChild(hint);
      var ext = document.createElement('span');
      ext.style.cssText = 'flex:0 0 auto;border-radius:6px;background:' + fmt.tint + ';color:' + fmt.color + ';font-size:8px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:2px 6px;';
      ext.textContent = fmt.ext;
      btn.appendChild(itile);
      btn.appendChild(txt);
      btn.appendChild(ext);
      btn.addEventListener('mouseenter', function () { btn.style.background = '#f1f8f4'; });
      btn.addEventListener('mouseleave', function () { btn.style.background = 'transparent'; });
      btn.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        pslCloseDownloadMenu();
        pslDownloadReply(fmt.id, text, persona);
      });
      list.appendChild(btn);
    });
    menu.appendChild(list);

    var foot = document.createElement('div');
    foot.style.cssText = 'display:flex;align-items:center;gap:6px;margin-top:4px;padding:6px 8px;border-radius:8px;background:#fafcfb;';
    foot.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="#7c8f88" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:0 0 auto"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
    var footText = document.createElement('span');
    footText.style.cssText = 'font-size:8px;font-weight:700;color:#7c8f88;';
    footText.textContent = 'Saved on this device · nothing uploaded';
    foot.appendChild(footText);
    menu.appendChild(foot);

    document.body.appendChild(backdrop);
    document.body.appendChild(menu);

    var menuH = menu.offsetHeight || 356;
    var openUp = rect.bottom + menuH + 8 > vh;
    var top = openUp ? rect.top - menuH - 6 : rect.bottom + 6;
    top = Math.max(8, Math.min(top, vh - menuH - 8));
    menu.style.top = top + 'px';
    menu.style.visibility = 'visible';
  }

  function pslVoiceOn() {
    return true;
  }

  function pslStopVoice() {
    pslVoiceRun += 1;
    try {
      if (window.speechSynthesis) window.speechSynthesis.cancel();
    } catch (e) { /* ignore */ }
    if (window.__pslActiveAudio && window.__pslActiveAudio !== pslVoiceAudio) {
      try { window.__pslActiveAudio.pause(); } catch (e) { /* ignore */ }
      window.__pslActiveAudio = null;
    }
    if (pslVoiceAudio) {
      try { pslVoiceAudio.pause(); } catch (e) { /* ignore */ }
      if (window.__pslActiveAudio === pslVoiceAudio) window.__pslActiveAudio = null;
      pslVoiceAudio = null;
    }
    if (pslVoiceUrl) {
      try { URL.revokeObjectURL(pslVoiceUrl); } catch (e) { /* ignore */ }
      pslVoiceUrl = '';
    }
    if (pslVoiceBtn) {
      pslVoiceBtn.innerHTML = pslListenLabel(false);
      pslVoiceBtn.setAttribute('data-playing', '0');
      pslVoiceBtn.style.background = 'transparent';
      pslVoiceBtn.style.color = '#000000';
    }
    pslVoiceBubble = null;
    pslVoiceBtn = null;
  }

  function pslVoiceLang(text) {
    var value = String(text || '');
    if (/[\\u0980-\\u09FF]/.test(value)) return 'bn';
    if (/[\\u0900-\\u097F]/.test(value)) return 'hi';
    if (/[\\u0B80-\\u0BFF]/.test(value)) return 'ta';
    if (/[\\u0C00-\\u0C7F]/.test(value)) return 'te';
    if (/[\\u0C80-\\u0CFF]/.test(value)) return 'kn';
    if (/[\\u0D00-\\u0D7F]/.test(value)) return 'ml';
    if (/[\\u0A00-\\u0A7F]/.test(value)) return 'pa';
    if (/[\\u0A80-\\u0AFF]/.test(value)) return 'gu';
    if (/[\\u0B00-\\u0B7F]/.test(value)) return 'or';
    if (/[\\u0600-\\u06FF]/.test(value)) return 'ur';
    // No Indian script in the text: follow the language chosen in the site
    // selector, so switching language switches the reply voice as well.
    try {
      var selected = String(localStorage.getItem('psl_lang') || '').toLowerCase();
      if (selected) return selected;
    } catch (e) { /* private mode */ }
    return 'en';
  }

  function pslPickVoice(voices, persona, lang, gender) {
    if (!voices || !voices.length) return null;
    var female = /female|zira|aria|jenny|samantha|susan|victoria|karen|moira|tessa|veena|heera|kalpana|swara|neerja|priya|raveena/i;
    var male = /male|david|guy|mark|daniel|alex|fred|george|ravi|hemant|madhur|prabhat/i;
    var base = lang === 'en' ? 'en' : lang;
    var matching = voices.filter(function (v) { return String(v.lang || '').toLowerCase().indexOf(base) === 0; });
    var pool = matching.length ? matching : (lang === 'en' ? voices.filter(function (v) { return String(v.lang || '').toLowerCase().indexOf('en') === 0; }) : []);
    if (!pool.length) return null;
    var wantsFemale = (gender || (persona === 'Arjun' ? 'male' : 'female')) !== 'male';
    var preferred = pool.filter(function (v) { return (wantsFemale ? female : male).test(v.name || ''); });
    return preferred[0] || pool[0];
  }

  // The user's own message is what the NLP layer reads. It lives in the
  // nearest preceding .ai-bubble-u bubble inside the same chat transcript.
  function pslLastUserText(bubble) {
    try {
      var box = bubble ? bubble.parentElement : null;
      if (box) {
        var children = Array.prototype.slice.call(box.children);
        var index = children.indexOf(bubble);
        for (var i = index - 1; i >= 0; i -= 1) {
          if (children[i].classList && children[i].classList.contains('ai-bubble-u')) {
            return (children[i].textContent || '').replace(/\s+/g, ' ').trim();
          }
        }
      }
      var all = document.querySelectorAll('.ai-bubble-u');
      if (all.length) return (all[all.length - 1].textContent || '').replace(/\s+/g, ' ').trim();
    } catch (e) { /* ignore */ }
    return '';
  }

  function pslBackendVoice(text, persona, run, done, lang, speed, toneId, userText) {
    fetch('/api/speech/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text,
        persona: persona,
        lang: lang || 'en',
        speed: speed || 1,
        tone: toneId || 'friendly',
        user_text: userText || ''
      })
    }).then(function (res) {
      if (!res.ok) throw new Error('Local voice unavailable');
      return res.blob();
    }).then(function (blob) {
      if (run !== pslVoiceRun) return;
      pslVoiceUrl = URL.createObjectURL(blob);
      var audio = new Audio(pslVoiceUrl);
      pslVoiceAudio = audio;
      window.__pslActiveAudio = audio;
      audio.onended = done;
      audio.onerror = function () {
        if (run !== pslVoiceRun) return;
        pslStopVoice();
        if (window.pslToast) window.pslToast('Voice could not play on this device.', 'warn');
      };
      return audio.play();
    }).catch(function () {
      if (run !== pslVoiceRun) return;
      // Backend unavailable: keep speech alive with the browser's own voice.
      var voices = [];
      try { voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : []; } catch (e) { voices = []; }
      var tone = pslToneFor(persona);
      var voice = pslPickVoice(voices, persona, lang, tone.gender);
      if (voice && typeof SpeechSynthesisUtterance === 'function') {
        try {
          var utter = new SpeechSynthesisUtterance(text);
          utter.voice = voice;
          utter.lang = voice.lang || (lang === 'en' ? 'en-US' : lang);
          utter.rate = tone.rate;
          utter.pitch = tone.pitch;
          utter.volume = tone.volume;
          utter.onend = done;
          utter.onerror = function () {
            if (run !== pslVoiceRun) return;
            pslStopVoice();
          };
          window.speechSynthesis.speak(utter);
          return;
        } catch (e) { /* fall through to the notice */ }
      }
      pslStopVoice();
      if (window.pslToast) window.pslToast('Voice could not play on this device.', 'warn');
    });
  }

  function pslSpeakText(text, persona, bubble, button) {
    var clean = String(text || '')
      .replace(/^\\s*(?:Anaya(?:\\s+Sen)?|Arjun)(?:\\s+AI)?\\s*[:\\-–—]\\s*/i, '')
      .replace(/\\s+/g, ' ')
      .trim()
      .slice(0, 2500);
    if (!clean) return;
    var lang = pslVoiceLang(clean);
    var speed = pslVoiceSpeed();
    pslLoadToneProfiles(lang);
    var toneId = pslVoiceTone();
    pslStopVoice();
    var run = pslVoiceRun;
    pslVoiceBubble = bubble || null;
    pslVoiceBtn = button || null;
    if (button) {
      button.innerHTML = pslListenLabel(true);
      button.setAttribute('data-playing', '1');
      button.style.background = '#000000';
      button.style.color = '#fff';
    }
    var done = function () {
      if (run === pslVoiceRun) pslStopVoice();
    };
    // Every tone (including the default) is rendered by the local backend:
    // one neural voice per language, the selected tone, and the NLP delivery
    // adjustment based on the user's own message.
    pslBackendVoice(clean, persona, run, done, lang, speed, toneId, pslLastUserText(bubble));
  }

  function pslEnsureDownloadButton(bubble, text, slot) {
    if (!bubble || bubble.querySelector('.psl-ai-download')) return;
    var dl = document.createElement('button');
    dl.type = 'button';
    dl.className = 'psl-ai-download';
    dl.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/></svg>';
    dl.setAttribute('aria-label', 'Download this reply');
    dl.setAttribute('title', 'Download reply (PDF, CSV, DOC, TXT, JSON, HL7)');
    dl.style.cssText = 'margin-left:2px;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:none;background:transparent;color:#000000;border-radius:999px;padding:0;cursor:pointer;vertical-align:middle;line-height:1;';
    dl.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      pslOpenDownloadMenu(dl, text, slot);
    });
    bubble.appendChild(dl);
  }

  function pslAttachListen(bubble, text, slot) {
    if (!bubble) return null;
    var existing = bubble.querySelector('.psl-ai-listen');
    if (existing) {
      pslEnsureDownloadButton(bubble, text, slot);
      return existing;
    }
    if (!text || /^(Typing\\.\\.\\.|Reading files locally\\.\\.\\.)$/i.test(text)) return null;
    if (/^(Attachment not analysed|Local AI is unavailable|Local AI took too long)/i.test(text)) return null;
    if (/^[📂⚠]/.test(text)) return null;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'psl-ai-listen';
    button.innerHTML = pslListenLabel(false);
    button.setAttribute('data-playing', '0');
    button.setAttribute('aria-label', 'Read this reply aloud');
    button.style.cssText = 'margin-left:6px;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:none;background:transparent;color:#000000;border-radius:999px;padding:0;cursor:pointer;vertical-align:middle;line-height:1;';
    button.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (button.getAttribute('data-playing') === '1') {
        pslStopVoice();
        return;
      }
      pslSpeakText(text, slot === 1 ? 'Arjun' : 'Anaya', bubble, button);
    });
    bubble.appendChild(button);
    pslEnsureDownloadButton(bubble, text, slot);
    return button;
  }

  function pslScanBox(box, slot) {
    var bubbles = box.querySelectorAll('.ai-bubble-b');
    for (var i = 0; i < bubbles.length; i++) {
      (function (el) {
        if (el.getAttribute('data-psl-voice-seen') === '1') return;
        var text = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (!text || /^(Typing\\.\\.\\.|Reading files locally\\.\\.\\.)$/i.test(text)) return;
        if (/^(Attachment not analysed|Local AI is unavailable|Local AI took too long)/i.test(text) || /^[📂⚠]/.test(text)) {
          el.setAttribute('data-psl-voice-seen', '1');
          return;
        }
        var button = pslAttachListen(el, text, slot);
        el.setAttribute('data-psl-voice-seen', '1');
        if (button && pslVoiceOn() && Date.now() > pslVoiceAutoAt) {
          pslSpeakText(text, slot === 1 ? 'Arjun' : 'Anaya', el, button);
        }
      })(bubbles[i]);
    }
  }

  function pslSyncVoiceButtons() {
    var on = pslVoiceOn();
    var buttons = document.querySelectorAll('[data-psl-voice-toggle]');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? 'Voice on. Tap to mute replies.' : 'Voice off. Tap to read replies aloud.');
      b.title = on ? 'Voice on - tap to mute' : 'Voice off - tap to enable';
      b.style.color = on ? '#0f5a45' : '#8a3f1d';
      b.style.background = on ? '#e8f3ee' : '#fff4ea';
      b.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;">' + (on ? 'volume_up' : 'volume_off') + '</span>';
    }
  }

  function pslToggleVoice() {
    var on = !pslVoiceOn();
    try { localStorage.setItem(PSL_VOICE_KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
    pslSyncVoiceButtons();
    if (!on) pslStopVoice();
    if (window.pslToast) window.pslToast(on ? 'Voice on - replies will be read aloud.' : 'Voice off.', on ? 'ok' : 'warn');
  }

  function pslSetMicState(active) {
    var buttons = document.querySelectorAll('[data-psl-mic]');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      b.setAttribute('data-listening', active ? '1' : '0');
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.disabled = !!active;
      b.style.background = active ? '#b8481f' : '#f7faf8';
      b.style.color = active ? '#fff' : '#0f5a45';
      b.style.borderColor = active ? '#b8481f' : '#cfe0d8';
      b.title = active ? 'Listening locally...' : 'Voice input (local Windows speech recognition)';
      b.setAttribute('aria-label', active ? 'Listening for your voice message' : 'Speak your message into the microphone');
    }
  }

  function pslStopVoiceInput() {
    if (pslMicController) {
      try { pslMicController.abort(); } catch (e) { /* ignore */ }
      pslMicController = null;
    }
    pslSetMicState(false);
  }

  function pslStartVoiceInput(slot) {
    var input = document.getElementById(slot === 1 ? 'ai-input-m' : 'ai-input-f');
    if (!input) return;
    if (pslMicController) {
      pslStopVoiceInput();
      return;
    }
    pslStopVoice();
    pslMicController = (typeof AbortController === 'function') ? new AbortController() : null;
    var controller = pslMicController;
    var timer = setTimeout(function () {
      try { if (controller) controller.abort(); } catch (e) { /* ignore */ }
    }, 25000);
    pslSetMicState(true);
    if (window.pslToast) window.pslToast('Listening locally... speak now.', 'ok');
    fetch('/api/speech/listen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seconds: 6 }),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error((data && data.error) || 'Local microphone recognition failed.');
        return data || {};
      });
    }).then(function (data) {
      var heard = String((data && data.text) || '').replace(/\\s+/g, ' ').trim();
      if (!heard) throw new Error('No speech detected. Tap the mic and try again.');
      var current = String(input.value || '').trim();
      input.value = current ? current + ' ' + heard : heard;
      try { input.focus(); } catch (e) { /* ignore */ }
      if (window.pslToast) window.pslToast('Voice input added. Check the text, then press Send.', 'ok');
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      if (window.pslToast) window.pslToast((err && err.message) ? err.message : 'Voice input failed. Check the microphone.', 'warn');
    }).then(function () {
      clearTimeout(timer);
      if (pslMicController === controller) pslMicController = null;
      pslSetMicState(false);
    });
  }

  function pslStopAllVoice() {
    pslStopVoiceInput();
    pslStopVoice();
  }

  function pslSyncSpeedButtons() {
    var speed = pslVoiceSpeed();
    var buttons = document.querySelectorAll('[data-psl-speed-value]');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var active = Number(b.getAttribute('data-psl-speed-value')) === speed;
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.style.background = active ? '#ffffff' : 'transparent';
      b.style.color = active ? '#0f4a3c' : 'rgba(255,255,255,.86)';
      b.title = speed === Number(b.getAttribute('data-psl-speed-value'))
        ? 'Current local speaking speed'
        : 'Set local speaking speed to ' + b.getAttribute('data-psl-speed-value') + 'x';
    }
  }

  function pslSetVoiceSpeed(value) {
    var speed = Number(value);
    if (PSL_SPEEDS.indexOf(speed) === -1) return;
    try { localStorage.setItem(PSL_SPEED_KEY, String(speed)); } catch (e) { /* private mode */ }
    pslStopVoice();
    pslSyncSpeedButtons();
    if (window.pslToast) window.pslToast('Speaking speed set to ' + speed + 'x.', 'ok');
  }

  function pslEnsureSpeedControl() {
    // Speed UI removed; speed defaults to 1x / NLP-configured per Indian language.
  }

  function pslSyncToneControls() {
    var value = pslVoiceTone();
    var buttons = document.querySelectorAll('[data-psl-gender-btn]');
    for (var i = 0; i < buttons.length; i += 1) {
      var btn = buttons[i];
      var active = btn.getAttribute('data-psl-gender-btn') === value;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.style.background = active ? '#ffffff' : 'transparent';
      btn.style.color = active ? '#0f4a3c' : 'rgba(255,255,255,.86)';
    }
  }

  function pslSetVoiceTone(value) {
    var allowed = false;
    var list = pslToneList();
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].id === value) { allowed = true; break; }
    }
    if (!allowed) return;
    try { localStorage.setItem(PSL_TONE_KEY, String(value)); } catch (e) { /* private mode */ }
    pslToneProfiles = null;
    pslToneProfilesKey = null;
    pslStopVoice();
    pslSyncToneControls();
    pslLoadToneProfiles();
    // Speak a short sample immediately so the difference between voices is
    // audible without sending a chat message first.
    // Auto-speak disabled: only speak when the user clicks the speaker button.
    if (window.pslToast) window.pslToast('Voice changed. Playing a sample…', 'ok');
  }

  function pslEnsureToneControl() {
    // Removed duplicate Female/Male row below Speed.
  }

  function pslInitVoice() {
    pslLoadToneProfiles();
    if (!window.__pslDlEsc) {
      window.__pslDlEsc = true;
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') pslCloseDownloadMenu();
      });
    }
    [['ai-send-f', 'ai-mic-f', 'ai-voice-f', 0], ['ai-send-m', 'ai-mic-m', 'ai-voice-m', 1]].forEach(function (pair) {
      var send = document.getElementById(pair[0]);
      if (!send) return;
      var composer = send.parentNode;
      if (!composer) return;

      if (!document.getElementById(pair[1])) {
        var mic = document.createElement('button');
        mic.type = 'button';
        mic.id = pair[1];
        mic.setAttribute('data-psl-mic', '1');
        mic.style.cssText = 'width:36px;height:36px;border-radius:999px;border:1px solid #cfe0d8;background:#f7faf8;color:#0f5a45;display:grid;place-items:center;cursor:pointer;flex:0 0 auto;';
        mic.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;">mic</span>';
        mic.addEventListener('click', function () { pslStartVoiceInput(pair[3]); });
        composer.insertBefore(mic, send);
      }
    });
    pslSyncVoiceButtons();
    ['ai-chat-f', 'ai-chat-m'].forEach(function (id) {
      var panel = document.getElementById(id);
      pslEnsureSpeedControl(panel);
      pslEnsureToneControl(panel);
    });
    pslSyncSpeedButtons();
    pslSyncToneControls();
    if (!pslMicController) pslSetMicState(false);

    [['ai-msgs-f', 0], ['ai-msgs-m', 1]].forEach(function (pair) {
      var box = document.getElementById(pair[0]);
      if (!box || box.getAttribute('data-psl-voice-observed') === '1') return;
      box.setAttribute('data-psl-voice-observed', '1');
      pslScanBox(box, pair[1]);
      if (typeof MutationObserver === 'function') {
        var observer = new MutationObserver(function () { pslScanBox(box, pair[1]); });
        observer.observe(box, { childList: true, subtree: true, characterData: true });
      }
    });

    ['ai-close-f', 'ai-close-m'].forEach(function (id) {
      var close = document.getElementById(id);
      if (!close || close.getAttribute('data-psl-voice-stop') === '1') return;
      close.setAttribute('data-psl-voice-stop', '1');
      close.addEventListener('click', pslStopAllVoice);
    });
    var switches = document.querySelectorAll('.ai-sw');
    for (var i = 0; i < switches.length; i++) {
      if (switches[i].getAttribute('data-psl-voice-stop') === '1') continue;
      switches[i].setAttribute('data-psl-voice-stop', '1');
      switches[i].addEventListener('click', pslStopAllVoice);
    }
  }

  window.pslStopAiVoice = pslStopAllVoice;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pslInitVoice);
  else pslInitVoice();
  setTimeout(pslInitVoice, 800);
  setTimeout(pslInitVoice, 2500);

  /* ---- professional chat skin + mouse-resizable window ---- */
  (function () {
    var CHAT_STYLE_ID = 'psl-ai-chat-style';
    if (!document.getElementById(CHAT_STYLE_ID)) {
      var css = [
        '#ai-chat-f,#ai-chat-m{display:flex!important;flex-direction:column!important;border-radius:16px!important;border:1px solid rgba(15,74,60,.16)!important;background:#fff!important;box-shadow:0 28px 70px -22px rgba(11,53,42,.5),0 3px 10px rgba(11,53,42,.08)!important;overflow:hidden!important;min-width:280px;min-height:380px;max-width:calc(100vw - 40px)!important;max-height:calc(100vh - 156px)!important;}',
        '.ai-prof-head{background:linear-gradient(135deg,#0c4235 0%,#0f5a45 55%,#17795d 100%)!important;border-bottom:1px solid rgba(255,255,255,.14)!important;padding:13px 14px 12px!important;flex:0 0 auto;position:relative;}',
        '.ai-prof-head::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.35),rgba(255,255,255,0));}',
        '#ai-msgs-f,#ai-msgs-m{flex:1 1 auto!important;height:auto!important;min-height:0!important;background:linear-gradient(180deg,#f6faf8 0%,#eef6f2 100%)!important;padding:14px!important;overflow-y:auto!important;scrollbar-width:thin;scrollbar-color:#bcd8ca transparent;}',
        '#ai-msgs-f::-webkit-scrollbar,#ai-msgs-m::-webkit-scrollbar{width:8px;}',
        '#ai-msgs-f::-webkit-scrollbar-thumb,#ai-msgs-m::-webkit-scrollbar-thumb{background:#c6ded2;border-radius:99px;border:2px solid transparent;background-clip:content-box;}',
        '.ai-bubble-u,.ai-bubble-b{max-width:88%!important;border-radius:14px!important;padding:9px 13px!important;font-size:13.5px!important;line-height:1.55!important;word-break:break-word;box-shadow:0 2px 8px rgba(15,74,60,.06);}',
        '.ai-bubble-u{background:linear-gradient(135deg,#0f5a45,#146b52)!important;color:#fff!important;border-bottom-right-radius:4px!important;box-shadow:0 8px 18px -10px rgba(15,90,69,.65)!important;}',
        '.ai-bubble-b{background:#fff!important;color:#16211d!important;border:1px solid #d9e9e1!important;border-bottom-left-radius:4px!important;}',
        '.ai-prof-chips{gap:6px!important;padding:9px 12px 2px!important;background:#fff!important;flex:0 0 auto;}',
        '.ai-prof-chips a,.ai-prof-chips button{font-size:10.5px!important;padding:5px 10px!important;border-radius:999px!important;border:1px solid rgba(15,74,60,.14)!important;text-decoration:none!important;transition:transform .12s ease,filter .12s ease;}',
        '.ai-prof-chips a:hover,.ai-prof-chips button:hover{transform:translateY(-1px);filter:brightness(.97);}',
        '.ai-prof-composer{padding:9px 12px 12px!important;background:#fff!important;border-top:1px solid #e7f0eb!important;flex:0 0 auto;gap:8px!important;}',
        '#ai-input-f,#ai-input-m{border-radius:999px!important;border:1px solid #cfe0d8!important;background:#f7faf8!important;padding:9px 14px!important;font-size:13px!important;min-height:40px;transition:border-color .15s ease,box-shadow .15s ease,background .15s ease;}',
        '#ai-input-f:focus,#ai-input-m:focus{outline:none!important;border-color:#0f5a45!important;background:#fff!important;box-shadow:0 0 0 3px rgba(15,90,69,.14)!important;}',
        '#ai-send-f,#ai-send-m{border-radius:999px!important;width:40px!important;height:40px!important;box-shadow:0 8px 18px -8px rgba(15,90,69,.7);transition:transform .12s ease;}',
        '#ai-send-f:hover,#ai-send-m:hover{transform:translateY(-1px);}',
        '.ai-sw{border-radius:999px!important;padding:4px 11px!important;font-size:10.5px!important;}',
        '.ai-sw.on{box-shadow:0 1px 5px rgba(0,0,0,.18);}',
        '.ai-resizebar{display:flex;align-items:center;gap:6px;height:14px;padding:0 6px 0 8px;background:#0b352a;color:#cfe6dc;cursor:nwse-resize;user-select:none;-webkit-user-select:none;touch-action:none;flex:0 0 auto;border-bottom:1px solid rgba(255,255,255,.08);}',
        '.ai-resizebar .ai-grip{width:8px;height:8px;flex:none;background-image:radial-gradient(circle,#9fd0bd 1px,transparent 1.3px);background-size:4px 4px;opacity:.7;}',
        '.ai-resizebar .ai-rlabel{font:700 8px/1 "Nunito Sans",system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:rgba(207,230,220,.72);white-space:nowrap;}',
        '.ai-sizebtns{margin-left:auto;display:flex;align-items:center;gap:2px;}',
        '.ai-sizebtns button{width:20px;height:16px;border:0;border-radius:5px;background:rgba(255,255,255,.1);color:#dff1e8;font:700 12px/1 system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;padding:0;}',
        '.ai-sizebtns button:hover{background:rgba(255,255,255,.24);color:#fff;}',
        '@media (max-width:359px){.ai-resizebar .ai-rlabel{display:none;}}',
        '.ai-bubble-b .ai-md-h1,.ai-bubble-b .ai-md-h2,.ai-bubble-b .ai-md-h3{color:#0f4a3c;font-weight:800;margin:6px 0 4px;line-height:1.3;}',
        '.ai-bubble-b .ai-md-h1{font-size:15px;}',
        '.ai-bubble-b .ai-md-h2{font-size:14px;}',
        '.ai-bubble-b .ai-md-h3{font-size:13px;}',
        '.ai-bubble-b strong{color:#0b352a;font-weight:800;}',
        '.ai-bubble-b .ai-md-ul,.ai-bubble-b .ai-md-ol{margin:6px 0 6px 18px;padding:0;}',
        '.ai-bubble-b .ai-md-ul{list-style:none;}',
        '.ai-bubble-b .ai-md-ul li{position:relative;padding-left:14px;margin:3px 0;}',
        '.ai-bubble-b .ai-md-ul li::before{content:"";position:absolute;left:0;top:7px;width:7px;height:7px;border-radius:999px;background:#0f5a45;}',
        '.ai-bubble-b .ai-md-ol{padding-left:20px;}',
        '.ai-bubble-b .ai-md-ol li{margin:3px 0;}',
        '.ai-bubble-b .ai-md-spacer{height:6px;}',
        '.ai-bubble-b .ai-md-callout{margin:8px 0;padding:8px 10px;border-left:3px solid #0f5a45;background:#f0faf5;border-radius:8px;font-weight:600;color:#0b352a;}',
        '.ai-bubble-b br{line-height:1.4;}'
      ].join('');
      var st = document.createElement('style');
      st.id = CHAT_STYLE_ID;
      st.textContent = css;
      (document.head || document.documentElement).appendChild(st);
    }

    var MIN_W = 280, MIN_H = 380;
    var baseW = Math.min(384, Math.max(MIN_W, window.innerWidth - 40));
    var baseH = Math.min(520, Math.max(MIN_H, window.innerHeight - 156));
    var state = { w: baseW, h: baseH };
    try {
      var saved = JSON.parse(localStorage.getItem('pslAiChatSize') || 'null');
      if (saved && isFinite(saved.w) && isFinite(saved.h)) {
        state = { w: Number(saved.w), h: Number(saved.h) };
      }
    } catch (err) {}

    function clampSize(w, h) {
      var maxW = Math.max(MIN_W, Math.min(600, window.innerWidth - 40));
      var maxH = Math.max(MIN_H, Math.min(760, window.innerHeight - 156));
      return {
        w: Math.max(MIN_W, Math.min(maxW, Math.round(w))),
        h: Math.max(MIN_H, Math.min(maxH, Math.round(h)))
      };
    }

    function panels() {
      var out = [];
      var a = document.getElementById('ai-chat-f');
      var b = document.getElementById('ai-chat-m');
      if (a) out.push(a);
      if (b) out.push(b);
      return out;
    }

    function applySize(persist) {
      state = clampSize(state.w, state.h);
      panels().forEach(function (el) {
        el.style.width = state.w + 'px';
        el.style.height = state.h + 'px';
      });
      if (persist) {
        try { localStorage.setItem('pslAiChatSize', JSON.stringify(state)); } catch (err) {}
      }
    }

    function addBar(panel) {
      if (panel.getAttribute('data-ai-prof') === '1') return;
      panel.setAttribute('data-ai-prof', '1');

      var head = panel.firstElementChild;
      if (head) head.classList.add('ai-prof-head');
      if (panel.children[2] && panel.children[2] !== panel.lastElementChild) {
        panel.children[2].classList.add('ai-prof-chips');
      }
      var composer = panel.lastElementChild;
      if (composer && composer !== head) composer.classList.add('ai-prof-composer');

      var bar = document.createElement('div');
      bar.className = 'ai-resizebar';
      bar.title = 'Drag to resize this chat window';
      bar.innerHTML = '<span class="ai-grip"></span>';

      bar.addEventListener('click', function (e) {
        var btn = e.target && e.target.closest ? e.target.closest('button[data-ai-size]') : null;
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        var val = btn.getAttribute('data-ai-size');
        if (val === '0') {
          state = clampSize(baseW, baseH);
        } else {
          var d = (val === '1' ? 1 : -1) * 48;
          state = { w: state.w + d, h: state.h + d };
        }
        applySize(true);
      });

      var drag = null;
      bar.addEventListener('pointerdown', function (e) {
        if (e.target && e.target.closest && e.target.closest('button')) return;
        if (e.button != null && e.button !== 0) return;
        drag = { x: e.clientX, y: e.clientY, w: state.w, h: state.h, id: e.pointerId };
        try { bar.setPointerCapture(e.pointerId); } catch (err) {}
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'nwse-resize';
        e.preventDefault();
      });
      bar.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        state = { w: drag.w + (drag.x - e.clientX), h: drag.h + (drag.y - e.clientY) };
        applySize(false);
      });
      function endDrag(e) {
        if (!drag) return;
        if (e && e.pointerId != null && e.pointerId !== drag.id) return;
        drag = null;
        try { bar.releasePointerCapture(e.pointerId); } catch (err) {}
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        applySize(true);
      }
      bar.addEventListener('pointerup', endDrag);
      bar.addEventListener('pointercancel', endDrag);
      bar.addEventListener('dblclick', function () {
        state = clampSize(baseW, baseH);
        applySize(true);
      });

      panel.insertBefore(bar, panel.firstElementChild);
    }

    panels().forEach(addBar);
    applySize(false);
    window.addEventListener('resize', function () { applySize(false); });
  })();


  /* ---- chat file attachments (image / pdf / any medical file) ---- */
  (function () {
    if (!window.pslChatAttachments) window.pslChatAttachments = { 0: [], 1: [] };
    if (!window.pslChatFileNotice) window.pslChatFileNotice = { 0: '', 1: '' };

    // inject styles
    var ASTYLE_ID = 'psl-ai-attach-style';
    if (!document.getElementById(ASTYLE_ID)) {
      var ast = document.createElement('style');
      ast.id = ASTYLE_ID;
      ast.textContent = [
        '.ai-attach-btn{width:36px;height:36px;border-radius:999px;border:1px solid #cfe0d8;background:#f7faf8;color:#0f5a45;display:grid;place-items:center;cursor:pointer;flex:0 0 auto;transition:background .15s ease,border-color .15s ease;}',
        '.ai-attach-btn:hover{background:#e8f3ee;border-color:#0f5a45;}',
        '.ai-attach-chips{display:flex;flex-wrap:wrap;gap:6px;padding:6px 12px 0;background:#fff;flex:0 0 auto;}',
        '.ai-attach-chip{display:inline-flex;align-items:center;gap:6px;background:#eef6f2;border:1px solid #cfe0d8;border-radius:999px;padding:4px 10px;font-size:11px;color:#0f4a3c;max-width:100%;}',
        '.ai-attach-chip img{width:22px;height:22px;object-fit:cover;border-radius:4px;}',
        '.ai-attach-chip .ai-chip-name{max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
        '.ai-attach-chip button{border:0;background:transparent;color:#8a3f1d;cursor:pointer;font-weight:700;padding:0 2px;}',
        '.ai-attach-notice{display:inline-block;background:#fff4ea;border:1px solid #f2d3bf;border-radius:999px;padding:3px 9px;font-size:10px;line-height:1.4;color:#8a3f1d;max-width:100%;}',
        '.ai-attach-row{display:flex;align-items:center;gap:8px;width:100%;}'
      ].join('');
      (document.head || document.documentElement).appendChild(ast);
    }

    function slotOf(panel) {
      return panel && panel.id === 'ai-chat-m' ? 1 : 0;
    }

    function renderChips(panel) {
      var slot = slotOf(panel);
      var wrap = panel.querySelector('.ai-attach-chips');
      if (!wrap) return;
      var files = window.pslChatAttachments[slot] || [];
      var notice = (window.pslChatFileNotice && window.pslChatFileNotice[slot]) || '';
      if (!files.length && !notice) { wrap.style.display = 'none'; wrap.innerHTML = ''; return; }
      wrap.style.display = 'flex';
      wrap.innerHTML = '';
      if (notice) {
        var noticeEl = document.createElement('span');
        noticeEl.className = 'ai-attach-notice';
        noticeEl.textContent = notice;
        wrap.appendChild(noticeEl);
      }
      files.forEach(function (f, idx) {
        var chip = document.createElement('span');
        chip.className = 'ai-attach-chip';
        var thumb = '';
        if (f.type && f.type.indexOf('image/') === 0 && f.dataUrl) {
          thumb = '<img src="' + f.dataUrl + '" alt="">';
        } else {
          thumb = '<span class="material-symbols-outlined" style="font-size:16px;">description</span>';
        }
        chip.innerHTML = thumb + '<span class="ai-chip-name">' + (f.name || 'file') + '</span>' +
          '<button type="button" data-idx="' + idx + '" title="Remove">&times;</button>';
        chip.querySelector('button').addEventListener('click', function () {
          window.pslChatAttachments[slot].splice(idx, 1);
          renderChips(panel);
        });
        wrap.appendChild(chip);
      });
    }

    function attachTo(panel) {
      if (!panel || panel.getAttribute('data-ai-attach') === '1') return;
      panel.setAttribute('data-ai-attach', '1');
      var input = panel.querySelector('input[id^="ai-input"]');
      var send = panel.querySelector('button[id^="ai-send"]');
      if (!input || !send) return;
      var composer = send.parentElement;
      if (!composer) return;

      // wrap input+send? Instead insert attach btn before input
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-attach-btn';
      btn.title = 'Attach image / PDF / medical file';
      btn.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;">attach_file</span>';

      var fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*,application/pdf,.txt,.md,.csv,.tsv,.json,.xml,.html,.log,.dcm,.dicom,.docx,.xlsx,.xlsm,.pptx,.ppsx,*/*';
      fileInput.multiple = true;
      fileInput.style.display = 'none';

      var chips = document.createElement('div');
      chips.className = 'ai-attach-chips';
      chips.style.display = 'none';

      // insert chips before composer row (composer is last element of panel)
      panel.insertBefore(chips, composer);
      composer.insertBefore(btn, input);
      composer.appendChild(fileInput);

      btn.addEventListener('click', function () { fileInput.click(); });

      fileInput.addEventListener('change', function () {
        var slot = slotOf(panel);
        var selected = Array.from(fileInput.files || []);
        var accepted = [];
        var skipped = [];
        selected.forEach(function (file) {
          if ((window.pslChatAttachments[slot] || []).length + accepted.length >= 6) {
            skipped.push(file.name + ' (max 6 files)');
            return;
          }
          if (file.size > 12 * 1024 * 1024) {
            skipped.push(file.name + ' (over 12 MB)');
            return;
          }
          accepted.push(file);
        });
        window.pslChatFileNotice[slot] = skipped.length
          ? 'Skipped: ' + skipped.join(', ') + '. Maximum 6 files, 12 MB each.'
          : '';
        renderChips(panel);
        accepted.forEach(function (file) {
          var reader = new FileReader();
          reader.onload = function (e) {
            window.pslChatAttachments[slot].push({
              name: file.name,
              type: file.type || '',
              size: file.size,
              dataUrl: String(e.target.result || '')
            });
            renderChips(panel);
          };
          reader.readAsDataURL(file);
        });
        fileInput.value = '';
      });

    }

    function initAttach() {
      var f = document.getElementById('ai-chat-f');
      var m = document.getElementById('ai-chat-m');
      if (f) attachTo(f);
      if (m) attachTo(m);
    }

    // run now and also on a delay (panels may be created later)
    initAttach();
    setTimeout(initAttach, 1000);
    setTimeout(initAttach, 3000);
  })();

  /* ---- minimal but valid PDF generator (no external dependency) ---- */
  function ascii(s) {
    return String(s == null ? '' : s)
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2013\u2014]/g, '-').replace(/[\u00d7]/g, 'x')
      .replace(/[\u2022\u25cf\u2713]/g, '-').replace(/[\u0967]/g, 'a')
      .replace(/[^\\x20-\\x7E]/g, ' ');
  }
  function buildPdf(title, lines) {
    var esc = function (s) { return ascii(s).replace(/\\\\/g, '\\\\\\\\').replace(/\\(/g, '\\\\(').replace(/\\)/g, '\\\\)'); };
    var content = 'BT\\n/F1 16 Tf\\n48 780 Td\\n(' + esc(title) + ') Tj\\n/F1 10 Tf\\n';
    for (var i = 0; i < lines.length; i++) content += '0 -18 Td\\n(' + esc(lines[i]) + ') Tj\\n';
    content += 'ET\\n';
    var objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = '<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
    objs[3] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
    objs[5] = '<< /Length ' + content.length + ' >>\\nstream\\n' + content + 'endstream';
    var pdf = '%PDF-1.4\\n';
    var offsets = [];
    for (var o = 1; o <= 5; o++) { offsets[o] = pdf.length; pdf += o + ' 0 obj\\n' + objs[o] + '\\nendobj\\n'; }
    var xref = pdf.length;
    pdf += 'xref\\n0 6\\n0000000000 65535 f \\n';
    for (var x = 1; x <= 5; x++) {
      var pad = ('0000000000' + offsets[x]).slice(-10);
      pdf += pad + ' 00000 n \\n';
    }
    pdf += 'trailer\\n<< /Size 6 /Root 1 0 R >>\\nstartxref\\n' + xref + '\\n%%EOF';
    return pdf;
  }

  window.pslDownloadPdf = function (fileName, title, lines) {
    try {
      var blob = new Blob([buildPdf(title, lines || [])], { type: 'application/pdf' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
      window.pslToast('Downloaded ' + fileName, 'ok');
    } catch (err) {
      window.pslToast('Could not prepare the download. Please try again.');
    }
  };

  /* ---- hash-only links must not re-navigate this iframe ---- */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    if (a.hasAttribute('data-path')) return;
    if (a.hasAttribute('data-psl-handled')) return;
    var href = a.getAttribute('href') || '';
    e.preventDefault();
    if (!href || href === '#') { return; }
    var target = document.getElementById(href.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      var head = target.querySelector('h1, h2, h3');
      var label = head ? (head.innerText || '').trim().slice(0, 46) : (target.id ? target.id.replace(/-/g, ' ') : 'the section');
      window.pslToast('Moved to ' + label);
    } else {
      window.pslToast('That section is not available on this screen.');
    }
  }, true);

  /* ---- section links: confirm when the target is already open ---- */
  var PATH_MESSAGES = {
    'accessibility': 'Accessibility Statement: WCAG 2.2 AA - screen-reader friendly, three text sizes and a high-contrast mode.',
    'rti': 'Right to Information: file an RTI request at rti@pashusahay.gov.in - response within 30 days.',
    'privacy-policy': 'Privacy Policy: location data is processed on-device and is never sold or shared.',
    'terms': 'Terms of Service: PashuSahay is a public-service platform - the emergency lines always work, 24x7.',
    'open-data': 'Open Data & APIs: case, shelter and veterinary datasets are available from the local repository.',
    'nodal-officers': 'State Nodal Officers: 12 state veterinary nodal officers are listed in the open-data registry.',
    'panchayat-livestock': 'Gram Panchayat Units: 1,104 panchayat livestock units are registered across West Bengal.',
    'spca-coordination': 'SPCA Coordination: 21 registered SPCA societies are linked to the dispatch grid.'
  };
  function visibleSections() {
    var out = [];
    var secs = document.querySelectorAll('section[id]');
    for (var i = 0; i < secs.length; i++) {
      if (secs[i].classList.contains('spa-hide')) continue;
      if (getComputedStyle(secs[i]).display === 'none') continue;
      out.push(secs[i].id);
    }
    return out.join(',');
  }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-path]') : null;
    if (!a) return;
    /* snapshot the visible sections before the router switches them */
    a.setAttribute('data-psl-vis-before', visibleSections());
  }, true);
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-path]') : null;
    if (!a) return;
    if (a.hasAttribute('data-psl-handled')) return;
    var path = a.getAttribute('data-path') || '';
    var label = (a.innerText || a.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60);
    var before = a.getAttribute('data-psl-vis-before') || visibleSections();
    setTimeout(function () {
      if (PATH_MESSAGES[path]) { window.pslToast(PATH_MESSAGES[path], 'ok'); return; }
      if (visibleSections() !== before) return;
      window.pslToast(label + ' is already open on this screen.');
    }, 170);
  });

  /* ---- every control without its own handler still confirms the action ---- */
  var SIG = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  function pageSig(el) {
    var len = 0;
    try {
      var clone = document.body.cloneNode(true);
      var st = clone.querySelector('#psl-toast-stack');
      if (st) st.remove();
      var sts = clone.querySelector('#psl-desktop-status');
      if (sts) sts.remove();
      len = clone.innerHTML.length;
    } catch (e) { len = 0; }
    return (el.className || '') + '|' + (el.getAttribute('aria-pressed') || '') + '|' + len;
  }
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('button, a[href], [role="button"]') : null;
    if (!el) return;
    /* remember the state before the control's own handler runs */
    SIG.set(el, pageSig(el));
  }, true);
  var MESSAGES = [
    [/\\bcall\\b|helpline|squad|ambulance unit/i, 'Connecting you to the nearest response unit - 1962 (24x7).'],
    [/download|pdf|export|gazette|\\bfile\\b/i, 'Preparing your file - the download starts in a moment.'],
    [/search|filter|find/i, 'Searching the PashuSahay registry...'],
    [/\\bmap\\b|navigate|directions|nearby|clinic/i, 'Opening the live GIS map for your area.'],
    [/track/i, 'Opening your case tracking view.'],
    [/report|submit/i, 'Opening the 5-step animal report workflow.'],
    [/refresh|retry|\\bsync\\b|reload/i, 'Re-syncing with the PashuSahay network...'],
    [/load (more|older)/i, 'Loading older records.'],
    [/mark all read/i, 'All notifications marked as read.'],
    [/language|english|\\u0939\\u093f\\u0928\\u094d\\u0926\\u0940|\\u09ac\\u09be\\u0982\\u09b2\\u09be/i, 'Language preference updated.'],
    [/continue|next|save|apply|confirm/i, 'Saved.'],
    [/back|close|cancel|dismiss/i, 'Closed.'],
    [/view|open|show/i, 'Opening the requested record.']
  ];
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('button, a[href], [role="button"]') : null;
    if (!el) return;
    if (el.closest('#psl-toast-stack')) return;
    if (el.hasAttribute('data-path') || el.hasAttribute('data-psl-login') || el.hasAttribute('data-psl-handled')) return;
    if (el.getAttribute('onclick')) return;
    var href = el.getAttribute('href') || '';
    if (href && href !== '#') return;
    /* build the label without the Material Symbols icon ligatures */
    var clone = el.cloneNode(true);
    var icons = clone.querySelectorAll('[class*="material-symbols"]');
    for (var k = icons.length - 1; k >= 0; k--) icons[k].parentNode.removeChild(icons[k]);
    var label = (clone.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!label || label.length > 60) return;
    /* icon-only controls (+, -, x) and the map's own controls speak for themselves */
    if (!/[a-zA-Z0-9]/.test(label)) return;
    if (el.closest('#gis-leaflet-map')) return;
    var sig0 = SIG.get(el);
    /* only speak up when there is something meaningful to say - no generic
       "Action confirmed" filler for controls that already do their job */
    var msg = '';
    for (var i = 0; i < MESSAGES.length; i++) { if (MESSAGES[i][0].test(label)) { msg = MESSAGES[i][1]; break; } }
    if (!msg) return;
    setTimeout(function () {
      if (sig0 && pageSig(el) !== sig0) return;   // the control has its own handler - it already gave feedback
      window.pslToast(msg);
    }, 70);
  });
window.pslRenderMd = function (text) {
  if (text == null) return '';
  var s = String(text);
  s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  s = s.replace(/^### (.*)$/gm, '<div class="ai-md-h3">$1</div>');
  s = s.replace(/^## (.*)$/gm, '<div class="ai-md-h2">$1</div>');
  s = s.replace(/^# (.*)$/gm, '<div class="ai-md-h1">$1</div>');
  s = s.replace(/[*][*](.+?)[*][*]/g, '<strong>$1</strong>');
  s = s.replace(/[*](.+?)[*]/g, '<em>$1</em>');
  var lines = s.split('\\n');
  var out = [];
  var listType = null;
  function closeList() { if (listType) { out.push(listType === 'ul' ? '</ul>' : '</ol>'); listType = null; } }
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i];
    var callout = /^\s*(First Aid|Next,|When to Call|Prevention|Treatment|Note):/i.test(ln);
    var m = ln.match(/^\s*[-*]\s+(.*)$/);
    var n = ln.match(/^\s*(\d+)\.\s+(.*)$/);
    if (callout) {
      closeList();
      out.push('<div class="ai-md-callout">' + ln + '</div>');
    } else if (m) {
      if (listType !== 'ul') { closeList(); out.push('<ul class="ai-md-ul">'); listType = 'ul'; }
      out.push('<li>' + m[1] + '</li>');
    } else if (n) {
      if (listType !== 'ol') { closeList(); out.push('<ol class="ai-md-ol">'); listType = 'ol'; }
      out.push('<li>' + n[2] + '</li>');
    } else {
      closeList();
      if (ln.trim() === '') { out.push('<div class="ai-md-spacer"></div>'); }
      else { out.push(ln); }
    }
  }
  closeList();
  s = out.join('\\n');
  s = s.replace(/\\n/g, '<br>');
  return s;
};

})();
</script>


`;

/* ---------------------------------------------------------------------------
 * Mobile-only wiring: language switch (বাংলা / EN / हिं) and the text-size
 * controls. Both are real: labels are swapped and the type scale changes.
 * ------------------------------------------------------------------------- */
const LANDING_MOBILE_SCRIPT = `
<script>
(function () {
  var T = window.pslToast || function () {};
  var D = document;

  var BN = {
    'Home': 'হোম', 'Report': 'রিপোর্ট', 'Nearby': 'কাছাকাছি', 'Cases': 'মামলা',
    'My Cases': 'আমার মামলা', 'Report Animal': 'পশু রিপোর্ট করুন',
    'Track Cases': 'মামলা ট্র্যাক', 'Vet Clinics': 'ভেট ক্লিনিক', 'Gaushalas': 'গৌশালা',
    'Anti-Rabies': 'অ্যান্টি-র‍্যাবিস', 'Mark all read': 'সব পড়া হয়েছে',
    'Call Squad': 'দল কল করুন', 'Live Map': 'লাইভ ম্যাপ', 'Health Log': 'স্বাস্থ্য লগ',
    'Call Shelter': 'আশ্রয় কল করুন', 'Load older cases': 'আরও পুরোনো মামলা',
    'Navigate': 'নেভিগেট করুন', 'New Case': 'নতুন মামলা', 'Back': 'ফিরে যান',
    'Continue': 'পরবর্তী', 'Report Emergency': 'জরুরি রিপোর্ট', 'Login': 'লগইন',
    'Emergency Helpline': 'জরুরি হেল্পলাইন', 'Retry': 'আবার চেষ্টা করুন',
    'Change': 'পরিবর্তন', 'View all': 'সব দেখুন', 'Call 1962': 'কল করুন 1962'
  };
  var HI = {
    'Home': 'होम', 'Report': 'रिपोर्ट', 'Nearby': 'निकटतम', 'Cases': 'मामले',
    'My Cases': 'मेरे मामले', 'Report Animal': 'पशु रिपोर्ट करें',
    'Track Cases': 'मामले ट्रैक', 'Vet Clinics': 'पशु चिकित्सा क्लिनिक', 'Gaushalas': 'गौशाला',
    'Anti-Rabies': 'एंटी-रेबीज़', 'Mark all read': 'सभी पढ़े गए',
    'Call Squad': 'दल को कॉल करें', 'Live Map': 'लाइव मैप', 'Health Log': 'स्वास्थ्य लॉग',
    'Call Shelter': 'आश्रय को कॉल करें', 'Load older cases': 'और पुराने मामले',
    'Navigate': 'नेविगेट करें', 'New Case': 'नया मामला', 'Back': 'वापस',
    'Continue': 'आगे', 'Report Emergency': 'आपातकालीन रिपोर्ट', 'Login': 'लॉग इन',
    'Emergency Helpline': 'आपात हेल्पलाइन', 'Retry': 'फिर प्रयास करें',
    'Change': 'बदलें', 'View all': 'सब देखें', 'Call 1962': 'कॉल करें 1962'
  };

  function lastTextNode(el) {
    var walker = D.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var node, last = null;
    while ((node = walker.nextNode())) { if ((node.nodeValue || '').trim()) last = node; }
    return last;
  }
  function applyLang(lang) {
    var map = lang === 'bn' ? BN : (lang === 'hi' ? HI : null);
    var nodes = D.querySelectorAll('a, button, span, p, h1, h2, h3');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest('#psl-toast-stack')) continue;
      if (el.children.length > 2) continue;
      var node = lastTextNode(el);
      if (!node) continue;
      var en = el.getAttribute('data-psl-en');
      if (!en) {
        var raw = (node.nodeValue || '').trim();
        if (!raw) continue;
        if (!BN[raw]) continue;
        en = raw;
        el.setAttribute('data-psl-en', en);
      }
      node.nodeValue = map && map[en] ? map[en] : en;
    }
    var btns = D.querySelectorAll('button');
    for (var b = 0; b < btns.length; b++) {
      var txt = (btns[b].textContent || '').trim();
      if (txt === 'বাংলা' || txt === 'EN' || txt === 'हिं') {
        var active = txt.toLowerCase() === lang;
        btns[b].classList.toggle('font-bold', active);
        btns[b].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    T(lang === 'bn' ? 'ভাষা বাংলায় পরিবর্তন হয়েছে।' : (lang === 'hi' ? 'भाषा हिन्दी में बदल दी गई है।' : 'Language switched to English.'), 'ok');
  }
  D.querySelectorAll('button').forEach(function (btn) {
    var txt = (btn.textContent || '').trim();
    if (txt === 'বাংলা') { btn.setAttribute('data-psl-handled', '1'); btn.addEventListener('click', function () { applyLang('bn'); }); }
    if (txt === 'EN') { btn.setAttribute('data-psl-handled', '1'); btn.addEventListener('click', function () { applyLang('en'); }); }
    if (txt === 'हिं') { btn.setAttribute('data-psl-handled', '1'); btn.addEventListener('click', function () { applyLang('hi'); }); }
  });

  /* ---------------- text size controls (A / A+ / A++) ---------------- */
  var sizes = { 'A': '15px', 'A+': '16px', 'A++': '18px' };
  D.querySelectorAll('button').forEach(function (btn) {
    var txt = (btn.textContent || '').trim();
    if (!sizes[txt]) return;
    btn.setAttribute('data-psl-handled', '1');
    btn.addEventListener('click', function () {
      D.documentElement.style.fontSize = sizes[txt];
      D.querySelectorAll('button').forEach(function (b) {
        var t = (b.textContent || '').trim();
        if (sizes[t]) b.setAttribute('aria-pressed', t === txt ? 'true' : 'false');
      });
      T('Text size set to ' + txt + '.', 'ok');
    });
  });

  /* ---------------- AI helper: open the chat, guard empty messages ---------------- */
  var pill = D.getElementById('ai-pill');
  if (pill) {
    pill.style.cursor = 'pointer';
    pill.addEventListener('click', function (e) {
      var icon = D.getElementById('ai-icon');
      if (icon && (e.target.closest('#ai-bubble') || !e.target.closest('#ai-icon'))) { icon.click(); return; }
      if (e.target && e.target.closest && e.target.closest('#ai-icon')) return;
      var icon = D.getElementById('ai-icon');
      if (icon) icon.click();
    });
  }
  [['ai-send-f', 'ai-input-f'], ['ai-send-m', 'ai-input-m']].forEach(function (pair) {
    var btn = D.getElementById(pair[0]);
    if (!btn) return;
    btn.setAttribute('data-psl-handled', '1');
    btn.addEventListener('click', function () {
      var input = D.getElementById(pair[1]);
      if (!input || !input.value.trim()) {
        T('Type your question first, then press send.', 'warn');
      }
    }, true);
  });

  /* ---------------- quick links inside the app map to the app pages ---------------- */
  var PAGE_BY_PATH = {
    'report-an-animal': 'report',
    'animal-rescue': 'report',
    'case-records': 'cases',
    'gis-map-and-shelters': 'nearby'
  };
  var PAGE_NAME = { 'report': 'Report Animal', 'cases': 'My Cases', 'nearby': 'Nearby Clinics' };
  D.querySelectorAll('a[data-path]').forEach(function (a) {
    var path = a.getAttribute('data-path');
    var page = PAGE_BY_PATH[path];
    if (!page) return;
    a.setAttribute('data-psl-handled', '1');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var nav = D.querySelector('[data-page-btn="' + page + '"]');
      if (nav) nav.click();
      T('Opening the ' + PAGE_NAME[page] + ' screen.', 'ok');
    });
  });

  /* ---------------- directions / navigate buttons ---------------- */
  D.querySelectorAll('button').forEach(function (btn) {
    var txt = (btn.textContent || '').trim();
    if (txt.indexOf('Navigate') === -1) return;
    btn.setAttribute('data-psl-handled', '1');
    btn.addEventListener('click', function () {
      var nav = D.querySelector('[data-page-btn="nearby"]');
      if (nav) nav.click();
      T('Turn-by-turn route opened - unit 04 is 6 minutes away.', 'ok');
    });
  });

  /* ---------------- in-page sheet (no native dialogs) ---------------- */
  function pslSheet(title, bodyHtml) {
    var old = D.getElementById('psl-sheet');
    if (old) old.remove();
    var back = D.createElement('div');
    back.id = 'psl-sheet';
    back.style.cssText = 'position:fixed;inset:0;z-index:2147482000;background:rgba(8,32,25,.5);display:flex;align-items:flex-end;justify-content:center;';
    var card = D.createElement('div');
    card.style.cssText = 'width:min(100%,430px);max-height:80vh;overflow:auto;background:#fffdfb;border-radius:20px 20px 0 0;padding:16px 16px 28px;box-shadow:0 -12px 36px rgba(0,0,0,.3);';
    var h = D.createElement('div');
    h.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;';
    var t = D.createElement('h3');
    t.textContent = title;
    t.style.cssText = 'font-size:15px;font-weight:800;color:#23281f;margin:0;';
    var x = D.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.setAttribute('data-psl-sheet-close', '1');
    x.style.cssText = 'font-size:17px;line-height:1;background:none;border:none;color:#5a6157;padding:4px 8px;';
    h.appendChild(t); h.appendChild(x);
    var body = D.createElement('div');
    body.style.cssText = 'font-size:12.5px;line-height:1.55;color:#3f4a44;';
    body.innerHTML = bodyHtml;
    card.appendChild(h); card.appendChild(body);
    back.appendChild(card);
    D.body.appendChild(back);
    function close() { if (back.parentNode) back.parentNode.removeChild(back); }
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    x.addEventListener('click', close);
    return close;
  }
  function rowsHtml(rows) {
    return rows.map(function (r) {
      return '<div style="display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid #eee7dc"><span style="font-weight:600;color:#23281f">' + r[0] + '</span><span style="color:#5a6157;text-align:right">' + r[1] + '</span></div>';
    }).join('');
  }
  function goPage(page) {
    var nav = D.querySelector('[data-page-btn="' + page + '"]');
    if (nav) nav.click();
  }
  function callNumber(number, who) {
    try { window.location.href = 'tel:' + number; } catch (e) { /* blocked in preview */ }
    T('Calling ' + who + ' (' + number + ')...', 'ok');
  }

  /* ---------------- real actions for the remaining mobile controls ---------------- */
  D.querySelectorAll('button, a').forEach(function (btn) {
    var clone = btn.cloneNode(true);
    clone.querySelectorAll('[class*="material-symbols"]').forEach(function (n) { n.remove(); });
    var txt = (clone.textContent || '').replace(/\\s+/g, ' ').trim();
    if (!txt) return;

    if (txt === 'Ledger') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        pslSheet('Chain-of-custody ledger', rowsHtml([
          ['Case PS-10482', 'Signed at 11:12 - K. Banerjee (SMO)'],
          ['Transport', 'Unit 04 - GPS trail attached'],
          ['Shelter intake', 'Beleghata Ward - 11:48'],
          ['Clinical notes', '3 entries - SHA-256 sealed'],
          ['Audit hash', '9f2c1d...a44e']
        ]));
      });
    } else if (txt === 'Health Log') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        pslSheet('Health log - PS-10482 (Canine)', rowsHtml([
          ['11:12', 'Triage - deep laceration, paw'],
          ['11:25', 'Sedation + wound wash'],
          ['12:04', 'Suture x3 - stable'],
          ['Next', 'Antibiotic course 5 days'],
          ['Vet', 'Dr. S. Das, BVSc']
        ]));
      });
    } else if (txt === 'Call Squad' || txt === 'Call Shelter' || txt === 'Call') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        callNumber(txt === 'Call Shelter' ? '03323700012' : '1962', txt === 'Call Shelter' ? 'the shelter desk' : 'the nearest rescue squad');
      });
    } else if (txt === 'Live Map' || txt === 'Map') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        goPage('nearby');
        T('Live GIS map opened for the nearest units.', 'ok');
      });
    } else if (txt.indexOf('Load older cases') === 0) {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        var list = btn.parentElement;
        var more = ['PS-10211', 'PS-09974', 'PS-09712'];
        more.forEach(function (id) {
          var row = D.createElement('div');
          row.className = 'inner-box';
          row.style.cssText = 'padding:10px;margin-top:8px;border:1px solid #e6ded2;border-radius:12px;background:#fff;';
          row.innerHTML = '<div style="font-weight:700;font-size:12px;color:#1f6f4a">' + id + '</div><div style="font-size:11.5px;color:#6b6f68">Archived record - resolved and sealed</div>';
          list.insertBefore(row, btn);
        });
        btn.textContent = 'All older cases loaded';
        btn.setAttribute('disabled', 'disabled');
        T('3 older cases loaded.', 'ok');
      });
    } else if (txt === 'Re-capture exact GPS') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        var label = D.getElementById('geo-label');
        var icon = D.getElementById('geo-icon');
        btn.textContent = 'Locating...';
        setTimeout(function () {
          btn.textContent = 'Re-capture exact GPS';
          if (label) label.textContent = 'GPS locked - +/- 8 m';
          if (icon) icon.textContent = 'location_on';
          T('GPS re-captured: 22.5867, 88.4178 (+/- 8 m).', 'ok');
        }, 900);
      });
    } else if (txt === 'Vet Clinics') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        goPage('nearby');
        T('Vet clinics around Kolkata opened.', 'ok');
      });
    } else if (txt === 'Anti-Rabies') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        pslSheet('Anti-Rabies drive schedule', rowsHtml([
          ['Kolkata Municipal Corp', 'Sat & Sun, 8:00 - 13:00'],
          ['Howrah Municipal', 'Wed, 9:00 - 14:00'],
          ['Nadia District', 'Fri, 9:30 - 15:00'],
          ['Cost', 'Free - collar, vaccine and certificate'],
          ['Nearest centre', 'Beleghata Ward - 1.2 km']
        ]));
      });
    } else if (txt === 'Change') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        var districts = ['Kolkata, West Bengal', 'Howrah, West Bengal', 'Nadia, West Bengal', 'Darjeeling, West Bengal', 'Patna, Bihar', 'Lucknow, Uttar Pradesh'];
        var html = districts.map(function (d) {
          return '<button type="button" data-psl-district="' + d + '" style="display:block;width:100%;text-align:left;padding:10px 12px;border-radius:10px;border:1px solid #e6ded2;background:#fff;margin-bottom:8px;font-weight:600;color:#23281f">' + d + '</button>';
        }).join('');
        html += '<p style="font-size:11.5px;color:#6b6f68;margin-top:6px">Units, shelters and case records are re-scoped to the selected district.</p>';
        pslSheet('Change district', html);
        D.querySelectorAll('[data-psl-district]').forEach(function (b) {
          b.addEventListener('click', function () {
            var name = b.getAttribute('data-psl-district');
            var target = null;
            var ps = D.querySelectorAll('p.font-display, p');
            for (var i = 0; i < ps.length; i++) {
              if ((ps[i].textContent || '').indexOf('Kolkata') !== -1 && ps[i].className.indexOf('font-display') !== -1) { target = ps[i]; break; }
            }
            if (target) target.textContent = name;
            var sheet = D.getElementById('psl-sheet');
            if (sheet) sheet.remove();
            T('Active district changed to ' + name + '.', 'ok');
          });
        });
      });
    } else if (txt.indexOf('Emergency Call') === 0) {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () { callNumber('1962', 'the national animal helpline'); });
    } else if (txt === 'download') {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        window.pslDownloadPdf('PashuSahay-My-Cases.pdf', 'PashuSahay - My Cases', [
          'Case ID | Status | Updated',
          'PS-10482 | Surgery 75% done | today',
          'PS-10390 | Shifted to shelter | yesterday',
          '',
          'Generated: ' + new Date().toLocaleString()
        ]);
      });
    } else if (txt.indexOf('Checking') === 0) {
      btn.setAttribute('data-psl-handled', '1');
      btn.addEventListener('click', function () {
        btn.textContent = 'Checking...';
        setTimeout(function () { btn.textContent = 'Checking...'; T('All records are up to date.', 'ok'); }, 700);
      });
    }
  });

  /* ---------------- advisory / guideline downloads ---------------- */
  D.querySelectorAll('button[aria-label="Download"]').forEach(function (btn) {
    btn.setAttribute('data-psl-handled', '1');
    btn.addEventListener('click', function () {
      var card = btn.closest('div.p-3') || btn.parentElement;
      var titleEl = card ? card.querySelector('p') : null;
      var title = titleEl ? titleEl.textContent.trim() : 'PashuSahay Advisory';
      var meta = card ? card.querySelectorAll('p')[1] : null;
      window.pslDownloadPdf(
        (title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 46) || 'pashusahay-advisory') + '.pdf',
        title,
        [title, '', meta ? meta.textContent.trim() : '', '', 'Issued by: PashuSahay / Government of India', 'Generated: ' + new Date().toLocaleString()]
      );
    });
  });

  /* ===================== REAL MAP + LIVE TRACKING ===================== */
  var MOBILE_PATH = [
    [22.5867, 88.4178],
    [22.6045, 88.3845],
    [22.5697, 88.3883],
    [22.5892, 88.4523],
    [22.5867, 88.4178]
  ];
  var MOBILE_UNITS = [
    { id: 'slv', name: 'Salt Lake State Vet Polyclinic', type: 'clinic', cat: 'Hospital', lat: 22.6045, lng: 88.3845, driver: 'Dr. S. Das' },
    { id: 'blg', name: 'Beleghata Municipal Animal Ward', type: 'shelter', cat: 'Shelter', lat: 22.5697, lng: 88.3883, driver: 'Dr. A. Sen' },
    { id: 'rsc', name: 'Sector 1 Rescue Center', type: 'shelter', cat: 'Shelter', lat: 22.5781, lng: 88.3901, driver: 'In-house team' }
  ];
  var mobileMap = null;
  var mobileMarkers = {};
  var mobileUnitMarker = null;
  var mobileTrail = null;
  var mobileTrailPts = [];
  var mobileLiveTimer = null;
  var mobileEta = 8;
  var mobileUnit = 'Unit 04';
  var mobileDriver = 'Sk. Rahim';
  var mobilePos = 0;

  function loadLeaflet(cb) {
    if (typeof L !== 'undefined') { cb(); return; }
    if (!D.getElementById('psl-leaflet-css')) {
      var l = D.createElement('link');
      l.id = 'psl-leaflet-css';
      l.rel = 'stylesheet';
      l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      D.head.appendChild(l);
    }
    var s = D.getElementById('psl-leaflet-js');
    if (!s) {
      s = D.createElement('script');
      s.id = 'psl-leaflet-js';
      s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      s.onload = function () { cb(); };
      D.head.appendChild(s);
    } else {
      s.addEventListener('load', cb);
    }
  }

  function mobileIcon(cat) {
    var bg = cat === 'Hospital' ? '#0f5a45' : (cat === 'Shelter' ? '#d97706' : '#dc2626');
    var icon = cat === 'Hospital' ? 'local_hospital' : (cat === 'Shelter' ? 'cottage' : 'emergency');
    return L.divIcon({
      className: 'psl-marker',
      html: '<div class="material-symbols-outlined" style="width:30px;height:30px;border-radius:9999px;background:' + bg + ';color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 9px rgba(0,0,0,.35);border:2px solid #fff;font-size:15px">' + icon + '</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 15]
    });
  }

  function mobilePoint(t) {
    var segs = [], total = 0;
    for (var i = 0; i < MOBILE_PATH.length - 1; i++) {
      var dx = MOBILE_PATH[i + 1][0] - MOBILE_PATH[i][0];
      var dy = MOBILE_PATH[i + 1][1] - MOBILE_PATH[i][1];
      var len = Math.sqrt(dx * dx + dy * dy);
      segs.push(len);
      total += len;
    }
    var want = t * total;
    for (var k = 0; k < segs.length; k++) {
      if (want <= segs[k] || k === segs.length - 1) {
        var r = segs[k] ? want / segs[k] : 0;
        return [
          MOBILE_PATH[k][0] + (MOBILE_PATH[k + 1][0] - MOBILE_PATH[k][0]) * r,
          MOBILE_PATH[k][1] + (MOBILE_PATH[k + 1][1] - MOBILE_PATH[k][1]) * r
        ];
      }
      want -= segs[k];
    }
    return MOBILE_PATH[0];
  }

  function selectMobileUnit(u) {
    mobileUnit = (u.name || 'Unit 04').split(' - ')[0];
    mobileDriver = u.driver || 'Sk. Rahim';
    tagNearestUnit();
    var unitEl = D.getElementById('psl-eta-unit');
    if (unitEl) unitEl.textContent = mobileUnit;
    var etaLine = D.getElementById('psl-eta-line');
    if (etaLine) etaLine.textContent = 'Arriving in ≤ ' + mobileEta + ' min · Driver: ' + mobileDriver;
  }

  function buildMobileMap() {
    var pins = D.getElementById('map-pins');
    if (!pins || D.getElementById('psl-mobile-map')) return;
    var card = pins.parentElement;
    if (!card) return;
    card.style.height = '296px';
    var holder = D.createElement('div');
    holder.id = 'psl-mobile-map';
    holder.style.cssText = 'position:absolute;inset:0;z-index:0;';
    card.insertBefore(holder, card.firstChild);
    pins.style.display = 'none';

    if (!D.getElementById('psl-mobile-map-style')) {
      var st = D.createElement('style');
      st.id = 'psl-mobile-map-style';
      st.textContent = '#psl-mobile-map .leaflet-control-zoom { margin-top:46px; }' +
        '#psl-mobile-map .leaflet-control-zoom a { width:30px;height:30px;line-height:30px;font-size:17px;color:#0f5a45;background:#fff; }' +
        '#psl-mobile-map .leaflet-control-attribution { font-size:9px;background:rgba(255,255,255,.8); }' +
        '#psl-mobile-map .leaflet-popup-content-wrapper { font-size:11px; }';
      D.head.appendChild(st);
    }

    loadLeaflet(function () {
      mobileMap = L.map('psl-mobile-map', { zoomControl: false, scrollWheelZoom: false }).setView([22.5867, 88.4178], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap'
      }).addTo(mobileMap);
      L.control.zoom({ position: 'topright' }).addTo(mobileMap);
      MOBILE_UNITS.forEach(function (u) {
        var m = L.marker([u.lat, u.lng], { icon: mobileIcon(u.cat) }).addTo(mobileMap);
        m.bindPopup('<b>' + u.name + '</b><br>' + u.driver + '<br>' + u.cat + ' asset');
        m.on('click', function () { selectMobileUnit(u); });
        mobileMarkers[u.id] = m;
        if (u.moving) mobileUnitMarker = m;
      });
      L.circleMarker([22.5645, 88.3433], {
        radius: 7, color: '#2563eb', fillColor: '#2563eb', fillOpacity: 1, weight: 2
      }).addTo(mobileMap).bindPopup('Your location');
      mobileTrail = L.polyline([], { color: '#dc2626', weight: 3, opacity: 0.6, dashArray: '4,6' }).addTo(mobileMap);
      setTimeout(function () { if (mobileMap) mobileMap.invalidateSize(); }, 250);
    });

    /* the map lives in a hidden page - refresh it when Nearby is opened */
    var nearby = D.querySelector('[data-page="nearby"]');
    if (nearby && window.MutationObserver) {
      new MutationObserver(function () {
        if (nearby.classList.contains('hidden')) return;
        if (mobileMap) { mobileMap.invalidateSize(); mobileMap.setView([22.5867, 88.4178], 13); }
      }).observe(nearby, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function mobileLivePins() {
    return D.querySelectorAll('#map-pins [data-unit-type]');
  }
  function paintMobileLive(tick) {
    window.pslMobileLiveTicks = tick;
    /* the rescue van moves on the real map */
    mobilePos = (mobilePos + 0.006) % 1;
    var pt = mobilePoint(mobilePos);
    if (mobileUnitMarker) mobileUnitMarker.setLatLng(pt);
    mobileTrailPts.push(pt);
    if (mobileTrailPts.length > 24) mobileTrailPts.shift();
    if (mobileTrail) mobileTrail.setLatLngs(mobileTrailPts);

    /* live clock badge */
    var badges = D.querySelectorAll('span');
    for (var b = 0; b < badges.length; b++) {
      var txt = badges[b].textContent || '';
      if (txt.indexOf('Live ') === 0) {
        var node = lastTextNode(badges[b]);
        if (node) node.nodeValue = 'Live ' + (10 - (tick % 10)) + 's';
        break;
      }
    }

    /* live ETA on the nearest-unit card */
    mobileEta = mobileEta <= 1 ? 8 : mobileEta - 1;
    var etaLine = D.getElementById('psl-eta-line');
    if (etaLine) etaLine.textContent = 'Arriving in ≤ ' + mobileEta + ' min · Driver: ' + mobileDriver;
    var etaUnit = D.getElementById('psl-eta-unit');
    if (etaUnit) etaUnit.textContent = mobileUnit;
    var unitEta = D.getElementById('psl-unit-eta');
    if (unitEta) unitEta.innerHTML = (0.4 + Math.sin(tick / 1.6) * 0.35).toFixed(1) + ' km away - ETA &le; ' + mobileEta + ' min';
  }
  function buildMobileLiveToggle() {
    var pins = D.getElementById('map-pins');
    if (!pins || D.getElementById('psl-mobile-live')) return;
    var card = pins.parentElement;
    var bar = card ? card.querySelector('div.flex.items-center.justify-between') : null;
    if (!bar) return;
    var btn = D.createElement('button');
    btn.type = 'button';
    btn.id = 'psl-mobile-live';
    btn.setAttribute('data-psl-handled', '1');
    btn.style.cssText = 'display:inline-flex;align-items:center;gap:4px;background:#0f5a45;color:#fff;border:none;border-radius:9999px;padding:4px 9px;font-size:10px;font-weight:800;letter-spacing:.05em;';
    btn.textContent = 'LIVE';
    btn.addEventListener('click', function () {
      if (mobileLiveTimer) {
        clearInterval(mobileLiveTimer);
        mobileLiveTimer = null;
        btn.textContent = 'PAUSED';
        btn.style.background = '#6b6f68';
      } else {
        btn.textContent = 'LIVE';
        btn.style.background = '#0f5a45';
        startMobileLive();
      }
      /* silent: the LIVE / PAUSED badge itself is the feedback */
    });
    bar.appendChild(btn);
  }
  function startMobileLive() {
    if (mobileLiveTimer) clearInterval(mobileLiveTimer);
    var tick = 0;
    mobileLiveTimer = setInterval(function () {
      tick++;
      paintMobileLive(tick);
    }, 1000);
    window.pslMobileLiveTicks = 0;
    paintMobileLive(0);
  }
  buildMobileMap();
  buildMobileLiveToggle();
  startMobileLive();

  /* ---------------- every control on the nearby map works ---------------- */
  function nearestUnitCard() {
    var ps = D.querySelectorAll('p');
    for (var i = 0; i < ps.length; i++) {
      if ((ps[i].textContent || '').indexOf('Nearest unit:') !== -1) return ps[i].parentElement;
    }
    return null;
  }
  function tagNearestUnit() {
    var card = nearestUnitCard();
    if (!card) return;
    var unitSpan = card.querySelector('span.text-primary');
    if (unitSpan && !unitSpan.id) unitSpan.id = 'psl-eta-unit';
    var ps = card.querySelectorAll('p');
    if (ps[1] && !ps[1].id) ps[1].id = 'psl-eta-line';
  }

  /* Dispatch link -> calls the helpline and confirms */
  var dispatchLink = null;
  var links = D.querySelectorAll('a');
  for (var di = 0; di < links.length; di++) {
    if ((links[di].textContent || '').indexOf('Dispatch') !== -1) { dispatchLink = links[di]; break; }
  }
  if (dispatchLink) {
    dispatchLink.setAttribute('data-psl-handled', '1');
    dispatchLink.addEventListener('click', function () {
      T('Dispatching via the 1962 national animal helpline...', 'ok');
    });
  }

  /* map pins are selectable units */
  var pins = mobileLivePins();
  for (var pi = 0; pi < pins.length; pi++) {
    (function (pin) {
      pin.setAttribute('data-psl-handled', '1');
      pin.setAttribute('role', 'button');
      pin.style.cursor = 'pointer';
      pin.addEventListener('click', function () {
        var spans = pin.querySelectorAll('span');
        var label = spans[spans.length - 1];
        var name = label ? (label.textContent || '').split('·')[0].trim() : 'Unit 04';
        mobileUnit = name || 'Unit 04';
        mobileDriver = pin.getAttribute('data-unit-type') === 'clinic' ? 'Dr. S. Das' : 'Sk. Rahim';
        tagNearestUnit();
        var unitEl = D.getElementById('psl-eta-unit');
        if (unitEl) unitEl.textContent = mobileUnit;
        /* silent: the nearest-unit card and the map pins are the feedback */
      });
    })(pins[pi]);
  }

  /* filter chips filter the real map markers and the facility list */
  D.querySelectorAll('.filter-chip').forEach(function (chip) {
    chip.setAttribute('data-psl-handled', '1');
    chip.addEventListener('click', function () {
      var f = chip.getAttribute('data-filter');
      var count = 0;
      MOBILE_UNITS.forEach(function (u) {
        var show = f === 'all' || u.type === f;
        var mk = mobileMarkers[u.id];
        if (!mk || !mobileMap) return;
        if (show) { mk.addTo(mobileMap); count++; }
        else { mk.removeFrom(mobileMap); }
      });
      var cards = D.querySelectorAll('[data-psl-cat]');
      var shown = 0;
      for (var c = 0; c < cards.length; c++) {
        var showCard = f === 'all' || cards[c].getAttribute('data-psl-cat') === f;
        cards[c].style.display = showCard ? '' : 'none';
        if (showCard) shown++;
      }
      T(f === 'all' ? ('Showing all ' + count + ' field units and ' + shown + ' facilities.') : (shown + ' ' + f + ' found near you (' + count + ' on the map).'), 'ok');
    });
  });

  /* ---------------- Find Ambulances / Clinics / Shelters ---------------- */
  function facilitiesHead() {
    var heads = D.querySelectorAll('h2');
    for (var i = 0; i < heads.length; i++) {
      if ((heads[i].textContent || '').indexOf('Verified Clinical Facilities') !== -1) return heads[i];
    }
    return null;
  }
  function tagFacilityCards() {
    var heads = D.querySelectorAll('[data-page="nearby"] h3');
    for (var i = 0; i < heads.length; i++) {
      var card = heads[i].closest('div.card');
      if (!card || card.getAttribute('data-psl-cat')) continue;
      var title = (heads[i].textContent || '').toLowerCase();
      var cat = 'clinic';
      if (title.indexOf('shelter') !== -1 || title.indexOf('ward') !== -1 || title.indexOf('gaushala') !== -1 || title.indexOf('rescue center') !== -1 || title.indexOf('ashram') !== -1) cat = 'shelter';
      if (title.indexOf('ambulance') !== -1 || title.indexOf('van') !== -1 || title.indexOf('mobile vet') !== -1) cat = 'ambulance';
      card.setAttribute('data-psl-cat', cat);
    }
  }

  function applyFind(type) {
    var chips = D.querySelectorAll('.filter-chip');
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].getAttribute('data-filter') === type) { chips[i].click(); break; }
    }
    var head = facilitiesHead();
    if (head && head.scrollIntoView) head.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function buildFindRow() {
    var head = facilitiesHead();
    if (!head || D.getElementById('psl-find-row')) return;
    var row = D.createElement('div');
    row.id = 'psl-find-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Find care near you');
    row.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:2px;';
    var finds = [
      ['clinic', '🏥', 'Find Clinics'],
      ['shelter', '🏡', 'Find Shelters']
    ];
    finds.forEach(function (f) {
      var b = D.createElement('button');
      b.type = 'button';
      b.setAttribute('data-psl-handled', '1');
      b.setAttribute('data-find', f[0]);
      b.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:9px 4px;border-radius:14px;border:1px solid rgba(31,111,74,.2);background:#fff;box-shadow:0 2px 8px rgba(10,51,42,.07);font-size:10.5px;font-weight:800;color:#1f6f4a;';
      b.innerHTML = '<span style="font-size:17px;line-height:1">' + f[1] + '</span>' + f[2];
      b.addEventListener('click', function () { applyFind(f[0]); });
      row.appendChild(b);
    });
    head.parentElement.parentElement.insertBefore(row, head.parentElement.nextSibling);
  }
  tagFacilityCards();

  buildFindRow();

  /* label the filter line so it is obvious */
  var filterRow = D.getElementById('nearby-filters');
  if (filterRow && !D.getElementById('psl-filter-label')) {
    var lab = D.createElement('div');
    lab.id = 'psl-filter-label';
    lab.style.cssText = 'display:flex;align-items:center;gap:5px;font-size:9.5px;font-weight:800;letter-spacing:.12em;color:#5a6157;margin:-2px 0 2px;';
    lab.innerHTML = '<span class="material-symbols-outlined" style="font-size:13px;color:#1f6f4a">filter_list</span>FILTER FIELD UNITS';
    filterRow.parentNode.insertBefore(lab, filterRow);
  }

  tagNearestUnit();

  /* ---------------- brand mark returns to the top ---------------- */
  D.querySelectorAll('a').forEach(function (a) {
    var txt = (a.textContent || '').replace(/\\s+/g, ' ').trim();
    var low = txt.toLowerCase();
    if (low.indexOf('pashusahay') === -1 || low.indexOf('animal welfare') === -1) return;
    a.setAttribute('data-psl-handled', '1');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (err) { window.scrollTo(0, 0); }
      T('Back to the top of the PashuSahay portal.', 'ok');
    });
  });
})();
</script>
`;

/* ---------------------------------------------------------------------------
 * Desktop-only wiring: language switch, case ledger search, gazette / notice
 * PDF downloads, map legend filters and the remaining static CTAs.
 * ------------------------------------------------------------------------- */
const LANDING_DESKTOP_SCRIPT = `
<script>
(function () {
  var D = document;

  /* ---- visible, accessible in-page feedback for desktop scripts ----------
     App-level toast selectors are hidden by the shell CSS, so desktop scripts
     get their own fixed status element inside this iframe document. Mobile
     keeps the shared no-op bridge toast; this override is desktop-only. */
  function pslDesktopStatus(msg, kind) {
    var el = D.getElementById('psl-desktop-status');
    if (!el) {
      el = D.createElement('div');
      el.id = 'psl-desktop-status';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:2147482000;max-width:min(92vw,520px);padding:10px 16px;border-radius:10px;color:#fff;font:600 13px/1.45 system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.3);opacity:0;pointer-events:none;transition:opacity .18s ease;';
      (D.body || D.documentElement).appendChild(el);
    }
    el.textContent = String(msg || '');
    el.style.background = kind === 'warn' ? '#8a3f1d' : (kind === 'ok' ? '#0f5a45' : '#0b352a');
    el.style.opacity = '1';
    if (el._pslStatusTimer) clearTimeout(el._pslStatusTimer);
    el._pslStatusTimer = setTimeout(function () { el.style.opacity = '0'; }, 5000);
  }
  window.pslDesktopStatus = pslDesktopStatus;
  window.pslToast = function (msg, kind) { pslDesktopStatus(msg, kind); };
  var T = window.pslToast;

  /* Ensure the 22-language trigger is reachable even if the markup helper
     could not patch the footer language row. */
  if (!D.querySelector('.psl-lang-22-trigger')) {
    var langTrigger = D.createElement('button');
    langTrigger.type = 'button';
    langTrigger.className = 'psl-lang-22-trigger';
    langTrigger.textContent = '🌐 22 Languages ▾';
    langTrigger.title = 'Choose from 22 Indian languages';
    langTrigger.style.cssText = 'position:fixed;right:14px;top:14px;z-index:2147482000;background:#0f5a45;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.25);';
    langTrigger.addEventListener('click', function () { if (window.pslOpen22Modal) window.pslOpen22Modal(); });
    D.body.appendChild(langTrigger);
  }

  /* ---------------- language switch (English / हिन्दी) ---------------- */
  var HI = {
    'Home': 'होम',
    'Citizen Services': 'नागरिक सेवाएँ',
    'Animal Rescue': 'पशु बचाव',
    'Veterinary Services': 'पशु चिकित्सा सेवाएँ',
    'Animal Health': 'पशु स्वास्थ्य',
    'GIS Map & Shelters': 'जीआईएस मैप व शेल्टर',
    'Case Records': 'मामला रिकॉर्ड',
    'Notices': 'सूचनाएँ',
    'Report Emergency': 'आपातकालीन रिपोर्ट',
    'Login': 'लॉग इन',
    'Helpdesk': 'सहायता केंद्र',
    'Search': 'खोजें',
    'Skip to Main Content': 'मुख्य सामग्री पर जाएँ'
  };
  function lastTextNode(el) {
    var walker = D.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var node, last = null;
    while ((node = walker.nextNode())) { if ((node.nodeValue || '').trim()) last = node; }
    return last;
  }
  function setLang(lang) {
    var nodes = D.querySelectorAll('a, button');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest('#psl-toast-stack')) continue;
      var node = lastTextNode(el);
      if (!node) continue;
      var en = el.getAttribute('data-psl-en');
      if (!en) {
        var raw = (node.nodeValue || '').trim();
        if (!HI[raw]) continue;
        en = raw;
        el.setAttribute('data-psl-en', en);
      }
      node.nodeValue = lang === 'hi' ? (HI[en] || en) : en;
    }
    var btns = D.querySelectorAll('button');
    for (var b = 0; b < btns.length; b++) {
      var txt = (btns[b].textContent || '').trim();
      if (txt === 'हिन्दी' || txt === 'English') {
        var active = (txt === 'हिन्दी') === (lang === 'hi');
        btns[b].classList.toggle('font-bold', active);
        btns[b].classList.toggle('underline', active);
        btns[b].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    T(lang === 'hi' ? 'भाषा हिन्दी में बदल दी गई है।' : 'Language switched to English.', 'ok');
  }
  D.querySelectorAll('button').forEach(function (btn) {
    // The header buttons already carry an inline pslSetLang handler wired by
    // enhanceDesktopDoc(); don't attach a second, older translator to them.
    if (btn.getAttribute('onclick')) return;
    var txt = (btn.textContent || '').trim();
    if (txt === 'हिन्दी') { btn.setAttribute('data-psl-handled', '1'); btn.addEventListener('click', function () { setLang('hi'); }); }
    if (txt === 'English') { btn.setAttribute('data-psl-handled', '1'); btn.addEventListener('click', function () { setLang('en'); }); }
  });

  /* ---------------- case ledger search ---------------- */
  var ledger = D.getElementById('case-ledger');
  if (ledger) {
    var searchBtn = null;
    ledger.querySelectorAll('button').forEach(function (b) { if ((b.textContent || '').trim() === 'Search') searchBtn = b; });
    if (searchBtn) {
      searchBtn.setAttribute('data-psl-handled', '1');
      searchBtn.addEventListener('click', function () {
        var input = ledger.querySelector('input');
        var q = (input && input.value || '').trim().toLowerCase();
        var rows = ledger.querySelectorAll('tbody tr');
        var shown = 0;
        rows.forEach(function (r) {
          var hit = !q || (r.textContent || '').toLowerCase().indexOf(q) !== -1;
          r.style.display = hit ? '' : 'none';
          if (hit) shown++;
        });
        T(q ? (shown + ' case record(s) match "' + q + '".') : ('Showing all ' + rows.length + ' public case records.'), shown ? 'ok' : 'warn');
      });
    }
  }

  /* ---------------- monthly case gazette (real PDF) ---------------- */
  D.querySelectorAll('a, button').forEach(function (a) {
    var txt = (a.textContent || '');
    if (txt.indexOf('Download Monthly Case Gazette') !== -1) {
      a.setAttribute('data-psl-handled', '1');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var sec = D.getElementById('case-ledger') || a.closest('section');
        var rows = sec ? sec.querySelectorAll('tbody tr') : [];
        var lines = ['PashuSahay - Monthly Case Gazette', 'District: Kolkata Municipal Corporation', 'Generated: ' + new Date().toLocaleString(), ''];
        for (var i = 0; i < rows.length; i++) {
          var c = rows[i].querySelectorAll('td');
          lines.push((c[0] ? c[0].textContent.trim() : '') + ' | ' + (c[1] ? c[1].textContent.trim() : '') + ' | ' + (c[2] ? c[2].textContent.trim() : '') + ' | ' + (c[3] ? c[3].textContent.trim() : '') + ' | ' + (c[6] ? c[6].textContent.trim() : ''));
        }
        lines.push('', 'Total public records: ' + rows.length, 'Issued by: PashuSahay / Government of India');
        window.pslDownloadPdf('PashuSahay-Case-Gazette.pdf', 'PashuSahay - Monthly Case Gazette', lines);
      });
    }
    if (txt.indexOf('Search Public Archive') !== -1) {
      a.setAttribute('data-psl-handled', '1');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var sec = D.getElementById('case-ledger');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        T('Public archive opened - 1,284 published case records (2019-2026).', 'ok');
      });
    }
    if (txt.indexOf('VETERINARY DIRECTORY') !== -1) {
      a.setAttribute('data-psl-handled', '1');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        try {
          parent.postMessage({ type: 'psl-open-login', role: 'BVSc Vet' }, '*');
        } catch (_) {}
      });
    }
  });

  /* ---------------- notice PDF downloads ---------------- */
  var notices = D.getElementById('notices');
  if (notices) {
    notices.querySelectorAll('a[href="#"]').forEach(function (a) {
      a.setAttribute('data-psl-handled', '1');
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var row = a.closest('div.p-4') || a.parentElement;
        var titleEl = row.querySelector('h4');
        var metaEl = row.querySelector('.font-label-sm');
        var bodyEl = row.querySelector('p');
        var title = titleEl ? titleEl.textContent.trim() : 'PashuSahay Notice';
        var lines = [
          title,
          '',
          'Circular: ' + (metaEl ? metaEl.textContent.trim() : '-'),
          '',
          bodyEl ? bodyEl.textContent.trim() : '',
          '',
          'Issued by: PashuSahay / Government of India',
          'Generated: ' + new Date().toLocaleString()
        ];
        var safe = title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 46);
        window.pslDownloadPdf((safe || 'pashusahay-notice') + '.pdf', title, lines);
      });
    });
  }

  /* ---------------- helpdesk ---------------- */
  D.querySelectorAll('a[data-path="helpdesk"]').forEach(function (a) {
    a.setAttribute('data-psl-handled', '1');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      T('National helpdesk: 1962 / 1800-425-0012 (24x7) - response within 15 minutes.', 'ok');
    }, true);
  });

  /* ---------------- visible filter line for the map ---------------- */
  var FILTER_CATS = [
    ['All', 'All Public Facilities'],
    ['Hospitals', 'State Veterinary Polyclinic'],
    ['Shelters', 'Registered Gaushala / Sanctuary'],
  ];
  function buildFilterChips() {
    var wrap = document.getElementById('gis-map-wrapper');
    if (!wrap || document.getElementById('gis-filter-chips')) return;
    var holder = null;
    var spans = wrap.querySelectorAll('span');
    for (var i = 0; i < spans.length; i++) {
      if ((spans[i].textContent || '').indexOf('GIS MAP LAYER') !== -1) { holder = spans[i].parentElement; break; }
    }
    if (!holder) return;

    var row = document.createElement('div');
    row.id = 'gis-filter-chips';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Filter map assets');
    row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:9px;padding-top:8px;border-top:1px solid rgba(15,90,69,.16);';
    var label = document.createElement('span');
    label.textContent = 'FILTER';
    label.style.cssText = 'font-size:9.5px;font-weight:800;letter-spacing:.12em;color:#5b6660;margin-right:2px;';
    row.appendChild(label);

    FILTER_CATS.forEach(function (pair, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-psl-handled', '1');
      b.setAttribute('data-cat', pair[0]);
      b.textContent = pair[0];
      b.style.cssText = 'border-radius:9999px;padding:3px 9px;font-size:10.5px;font-weight:700;cursor:pointer;border:1px solid rgba(15,90,69,.22);background:' + (idx === 0 ? '#0f5a45;color:#fff' : 'rgba(255,255,255,.75);color:#0f5a45');
      b.addEventListener('click', function () {
        var chips = document.querySelectorAll('#gis-filter-chips button');
        for (var c = 0; c < chips.length; c++) {
          var on = c === idx;
          chips[c].style.background = on ? '#0f5a45' : 'rgba(255,255,255,.75)';
          chips[c].style.color = on ? '#fff' : '#0f5a45';
          chips[c].setAttribute('aria-pressed', on ? 'true' : 'false');
        }
        var sel = document.getElementById('gis-filter-dropdown');
        if (sel) sel.value = pair[1];
        if (window.gisFilterCategory) window.gisFilterCategory(pair[1]);
      });
      row.appendChild(b);
    });
    holder.appendChild(row);
  }
  buildFilterChips();

  /* ---------------- GIS legend acts as a map filter ---------------- */
  var wrap = D.getElementById('gis-map-wrapper');
  if (wrap) {
    [['Hospital', 'State Veterinary Polyclinic'], ['Shelter', 'Registered Gaushala / Sanctuary']].forEach(function (pair) {
      var spans = wrap.querySelectorAll('span');
      for (var i = 0; i < spans.length; i++) {
        var txt = (spans[i].textContent || '').trim();
        if (txt === pair[0] && spans[i].querySelector('span.rounded-full')) {
          spans[i].style.cursor = 'pointer';
          spans[i].setAttribute('role', 'button');
          spans[i].setAttribute('data-psl-handled', '1');
          spans[i].setAttribute('title', 'Show only ' + pair[0] + ' assets');
          spans[i].addEventListener('click', function () {
            var sel = D.getElementById('gis-filter-dropdown');
            if (sel) sel.value = pair[1];
            if (window.gisFilterCategory) window.gisFilterCategory(pair[1]);
          });
          break;
        }
      }
    });
  }
})();
</script>
`;

const SMOOTH_SCROLL_HIDE_SCROLLBAR_STYLE = `
<style id="psl-unique-scrollbar-smooth">
html, body, * {
  scrollbar-width: none !important;
  -ms-overflow-style: none !important;
  scroll-behavior: smooth !important;
}
::-webkit-scrollbar {
  display: none !important;
  width: 0 !important;
  height: 0 !important;
  background: transparent !important;
}
</style>
`;



const DESKTOP_LANG_SELECTOR = `<div id="psl-header-lang-selector" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container-low hover:bg-surface-container border border-primary/25 hover:border-primary/50 shadow-sm transition-all cursor-pointer select-none" style="margin-left:8px;" onclick="window.pslOpen22Modal && window.pslOpen22Modal()" title="Language / ভাষা নির্বাচন করুন (22 Indian Languages)"><span class="text-[14px]">🌐</span><span id="psl-header-current-lang" class="font-bold text-[12.5px] text-ink font-sans">English</span><span class="text-[10px] text-primary font-bold opacity-75">▾</span></div>`;


const DESKTOP_LOGIN_BUTTON = `<a data-psl-login href="#" class="inline-flex items-center gap-2 bg-primary text-on-primary px-5 py-2.5 rounded font-title-md text-title-md font-semibold shadow-sm transition-colors" style="margin-left:10px"><span class="material-symbols-outlined text-[20px]">login</span>Login</a>`;
const MOBILE_LOGIN_BUTTON = `<button data-psl-login type="button" class="w-full min-h-[52px] bg-primary text-on-primary font-display font-extrabold text-[15px] rounded-xl shadow-lg flex items-center justify-center gap-2 active:scale-[.98] transition-transform" style="margin-top:10px"><span class="material-symbols-outlined text-[22px]">login</span><span>LOGIN TO PASHUSAHAY</span></button>`;

// --- GIS Tactical Map & Route Navigation Layer for Desktop ---
const GIS_HEAD_INJECTIONS = `
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  /* Desktop topbar: let the login control wrap instead of clipping
     on narrower desktop widths. Scoped to the desktop document only. */
  header .self-end { flex-wrap: wrap; justify-content: flex-end; row-gap: 8px; }
  #gis-leaflet-map .leaflet-popup-content-wrapper { border-radius: 8px; font-family: Outfit, sans-serif; box-shadow: 0 4px 16px rgba(0,0,0,0.18); }
  /* Zoom (+ / -) control, styled for the landing page */
  #gis-leaflet-map .leaflet-control-zoom { border: none; border-radius: 12px; overflow: hidden; box-shadow: 0 8px 22px rgba(11,53,42,0.22); margin: 14px 14px 0 0; z-index: 500; }
  #gis-leaflet-map .leaflet-control-zoom a { width: 36px; height: 36px; line-height: 36px; background: #ffffff; color: #0f5a45; font-size: 20px; font-weight: 700; border-bottom: 1px solid #d9efe4; text-align: center; }
  #gis-leaflet-map .leaflet-control-zoom a:hover { background: #d9efe4; color: #0b352a; }
  #gis-leaflet-map .leaflet-control-zoom a:last-child { border-bottom: none; }
  #gis-leaflet-map .leaflet-control-attribution { font-size: 10px; background: rgba(255,255,255,0.85); }
  .vet-marker { display: flex; align-items: center; justify-content: center; border-radius: 9999px; color: #fff; box-shadow: 0 4px 10px rgba(0,0,0,0.3); border: 2px solid #fff; cursor: pointer; transition: transform .15s; }
  .vet-marker:hover { transform: scale(1.15); }
  .vet-marker.hospital { background: #0f5a45; }
  .vet-marker.shelter { background: #d97706; }
  .vet-marker.ambulance { background: #dc2626; }
  .vet-pulse { position: absolute; inset: -5px; border-radius: 9999px; border: 2px solid #dc2626; animation: vetPulse 1.8s infinite; pointer-events: none; }
  @keyframes vetPulse { 0% { transform: scale(0.9); opacity: 1; } 100% { transform: scale(1.8); opacity: 0; } }
</style>
`;

const GIS_MAP_CONTAINER_REPLACEMENT = `
<div id="gis-status-panel" role="status" aria-live="polite" class="text-[11px] font-semibold text-primary bg-surface-container-low border border-primary/20 rounded px-3 py-2 mb-2" style="display:flex;align-items:center;gap:8px;"><span class="material-symbols-outlined text-[16px]">info</span><span id="gis-status-text">GIS STATUS: Ready — search a district/city or PIN, or select a facility to inspect and dispatch.</span></div>
<div id="gis-map-wrapper" class="w-full h-[460px] lg:h-auto lg:flex-1 relative overflow-hidden rounded" style="min-height:460px;background:#e5eee8;">
  <div id="gis-leaflet-map" style="width:100%;height:100%;position:absolute;inset:0;z-index:0;">
    <iframe id="gis-fallback-iframe" width="100%" height="100%" frameborder="0" scrolling="no" marginheight="0" marginwidth="0" src="https://www.openstreetmap.org/export/embed.html?bbox=88.34%2C22.52%2C88.47%2C22.63&amp;layer=mapnik&amp;marker=22.5867%2C88.4178" style="border:0;width:100%;height:100%;"></iframe>
  </div>
  <!-- Floating Route Navigation HUD (Appears when Get Route Navigation is clicked) -->
  <div id="gis-route-banner" class="hidden absolute bottom-3 left-3 right-3 bg-white/95 backdrop-blur-md p-3 rounded-lg shadow-lg border border-primary/25 z-10 flex items-center justify-between gap-3">
    <div class="flex items-center gap-2.5 min-w-0">
      <span class="material-symbols-outlined text-primary text-[24px] shrink-0">directions_car</span>
      <div class="min-w-0">
        <div class="font-bold text-[12.5px] text-primary flex items-center gap-2">
          <span id="gis-route-facility-name">Route to Salt Lake Polyclinic</span>
          <span class="bg-primary text-white text-[10.5px] px-2 py-0.5 rounded font-mono" id="gis-route-meta">4.8 km • ~14 min</span>
        </div>
        <p class="text-[11px] text-on-surface-variant truncate" id="gis-route-instructions">Recommended route via EM Bypass &amp; Salt Lake 1st Ave.</p>
      </div>
    </div>
    <a id="gis-google-maps-link" href="https://www.google.com/maps/dir/?api=1&amp;destination=22.5867,88.4178" target="_blank" rel="noopener noreferrer" class="bg-primary text-on-primary text-[11.5px] font-bold px-3 py-1.5 rounded flex items-center gap-1 hover:bg-primary-container transition-colors shrink-0">
      <span>Turn-by-turn</span>
      <span class="material-symbols-outlined text-[14px]">open_in_new</span>
    </a>
  </div>
`;

const GIS_MAP_SCRIPT = `
<script>
(function() {
  var VET_FACILITIES = [
    {
      uid: "WB-VET-0091",
      name: "Salt Lake State Veterinary Polyclinic",
      cat: "Hospital",
      pin: "700091",
      lat: 22.5867,
      lng: 88.4178,
      addr: "Ward 31, Bidhannagar, North 24 Parganas",
      hours: "24×7 Trauma & In-patient Facility",
      staff: "4 On-call Surgeons, 6 Veterinary Technicians",
      cap: "Oxygen Support, Digital X-Ray, Large Animal Hydraulic Hoist",
      phone: "+91 33 2337 4102 / Ext 14",
      rawPhone: "03323374102",
      eta: "14 mins (4.8 km)",
      routeVia: "Via EM Bypass & Salt Lake Broadway"
    },
    {
      uid: "WB-VET-0045",
      name: "Belgachia Central Veterinary Hospital",
      cat: "Hospital",
      pin: "700037",
      lat: 22.6045,
      lng: 88.3845,
      addr: "68 Kshudiram Bose Sarani, Belgachia, Kolkata 700037",
      hours: "24×7 Apex Emergency Trauma Care & OPD",
      staff: "8 Veterinary Officers, 12 Support Technicians",
      cap: "Critical Care ICU, Sonography, Blood Bank, Large Ruminant OT",
      phone: "+91 33 2556 5611 / Ext 02",
      rawPhone: "03325565611",
      eta: "18 mins (6.2 km)",
      routeVia: "Via Jessore Rd & RG Kar Rd"
    },
    {
      uid: "WB-SHT-0112",
      name: "Beleghata Municipal Animal Ward & Shelter",
      cat: "Shelter",
      pin: "700010",
      lat: 22.5697,
      lng: 88.3883,
      addr: "CIT Road Scheme IV-M, Beleghata, Kolkata 700010",
      hours: "08:00 AM – 08:00 PM Daily (Intake 24×7)",
      staff: "2 Resident Vets, 15 Animal Handlers & Feeders",
      cap: "120-bed Convalescence Shelter, Anti-Rabies OPD, ABC Sterilization",
      phone: "+91 33 2370 8944",
      rawPhone: "03323708944",
      eta: "12 mins (3.9 km)",
      routeVia: "Via CIT Rd & Beliaghata Main Rd"
    },
    {
      uid: "WB-SHT-0089",
      name: "Kolkata SPCA Sanctuary & Rescue Center",
      cat: "Shelter",
      pin: "700014",
      lat: 22.5662,
      lng: 88.3648,
      addr: "27 Bowbazar / Entally, Central Kolkata 700014",
      hours: "24×7 Emergency Holding & Sanctuary",
      staff: "3 Vets, 20 Rescue Caretakers",
      cap: "Avian Trauma Enclosure, Canine Isolation Ward, Equine Paddock",
      phone: "+91 33 2284 3110",
      rawPhone: "03322843110",
      eta: "22 mins (8.1 km)",
      routeVia: "Via AJC Bose Flyover"
    }
  ];

  var currentSelectedFac = VET_FACILITIES[0];
  var gisMapInstance = null;
  var gisMarkers = [];
  var gisRoutePolyline = null;
  var gisUserLocationMarker = null;

  function selectGisFacility(fac) {
    currentSelectedFac = fac;
    var uidEl = document.getElementById('gis-inspect-uid');
    var nameEl = document.getElementById('gis-inspect-name');
    var addrEl = document.getElementById('gis-inspect-addr');
    var hoursEl = document.getElementById('gis-inspect-hours');
    var staffEl = document.getElementById('gis-inspect-staff');
    var capEl = document.getElementById('gis-inspect-cap');
    var phoneEl = document.getElementById('gis-inspect-phone');
    var phoneLink = document.getElementById('gis-inspect-phone-link');
    var gmapsLink = document.getElementById('gis-google-maps-link');

    if (uidEl) uidEl.textContent = 'UID: ' + fac.uid;
    if (nameEl) nameEl.textContent = fac.name;
    if (addrEl) addrEl.textContent = fac.addr;
    if (hoursEl) hoursEl.textContent = fac.hours;
    if (staffEl) staffEl.textContent = fac.staff;
    if (capEl) capEl.textContent = fac.cap;
    if (phoneEl) phoneEl.textContent = fac.phone;
    if (phoneLink) phoneLink.href = 'tel:' + (fac.rawPhone || '1962');
    if (gmapsLink) gmapsLink.href = 'https://www.google.com/maps/dir/?api=1&destination=' + fac.lat + ',' + fac.lng;

    var iframe = document.getElementById('gis-fallback-iframe');
    if (iframe && !gisMapInstance) {
      iframe.src = 'https://www.openstreetmap.org/export/embed.html?bbox=' + (fac.lng - 0.05).toFixed(4) + '%2C' + (fac.lat - 0.05).toFixed(4) + '%2C' + (fac.lng + 0.05).toFixed(4) + '%2C' + (fac.lat + 0.05).toFixed(4) + '&layer=mapnik&marker=' + fac.lat + '%2C' + fac.lng;
    }
  }

  function createGisMarkerIcon(cat) {
    var bg = cat === 'Hospital' ? '#0f5a45' : (cat === 'Shelter' ? '#d97706' : '#dc2626');
    var icon = cat === 'Hospital' ? 'local_hospital' : (cat === 'Shelter' ? 'cottage' : 'emergency');
    var pulse = cat === 'Ambulance' ? '<div class="vet-pulse"></div>' : '';
    return L.divIcon({
      className: 'custom-gis-div-icon',
      html: '<div class="vet-marker ' + cat.toLowerCase() + '" style="width:34px;height:34px;background:' + bg + ';position:relative;">' +
            pulse + '<span class="material-symbols-outlined" style="font-size:18px;">' + icon + '</span></div>',
      iconSize: [34, 34],
      iconAnchor: [17, 17],
      popupAnchor: [0, -18]
    });
  }

  function initGisLeaflet() {
    if (typeof L === 'undefined') {
      setTimeout(initGisLeaflet, 250);
      return;
    }
    var container = document.getElementById('gis-leaflet-map');
    if (!container || gisMapInstance) return;

    var iframe = document.getElementById('gis-fallback-iframe');
    if (iframe) iframe.remove();

    gisMapInstance = L.map('gis-leaflet-map', {
      center: [22.5867, 88.4178],
      zoom: 13,
      zoomControl: false,
      scrollWheelZoom: false
    });

    /* Zoom (+ / -) sits in the top-right corner so it never hides behind the
       "GIS Map Layer" legend card in the top-left of the map. */
    L.control.zoom({ position: 'topright' }).addTo(gisMapInstance);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors | PashuSahay GIS'
    }).addTo(gisMapInstance);

    VET_FACILITIES.forEach(function (fac) {
      var m = L.marker([fac.lat, fac.lng], { icon: createGisMarkerIcon(fac.cat) }).addTo(gisMapInstance);
      m.facilityData = fac;
      m.bindPopup('<div style="padding:4px;min-width:180px;">' +
        '<span style="font-size:10.5px;font-weight:700;color:' + (fac.cat === 'Hospital' ? '#0f5a45' : (fac.cat === 'Shelter' ? '#d97706' : '#dc2626')) + ';">' + fac.cat + ' • ' + fac.uid + '</span>' +
        '<h4 style="margin:2px 0 4px;font-size:13px;font-weight:700;color:#0b352a;">' + fac.name + '</h4>' +
        '<p style="margin:0 0 6px;font-size:11.5px;color:#555;">' + fac.addr + '</p>' +
        '<button type="button" class="gis-inspect-btn" data-uid="' + fac.uid + '" style="background:#0f5a45;color:#fff;border:none;border-radius:4px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;">Inspect Record</button>' +
        '</div>');
      m.on('click', function () { selectGisFacility(fac); });
      gisMarkers.push(m);
    });

    window.selectGisByUid = function (uid) {
      var target = VET_FACILITIES.find(function (f) { return f.uid === uid; });
      if (target) selectGisFacility(target);
    };

    /* The "Inspect Record" button lives inside a Leaflet popup, so its click is
       handled by delegation instead of an inline onclick attribute. */
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.gis-inspect-btn') : null;
      if (!btn) return;
      var uid = btn.getAttribute('data-uid');
      if (uid && window.selectGisByUid) window.selectGisByUid(uid);
    });

    /* The map boots inside a hidden SPA section (zero height), so its size is
       refreshed whenever the section is revealed, the wrapper resizes or the
       window changes size. Without this the map renders only in a corner. */
    function refreshGisSize() {
      if (!gisMapInstance) return;
      gisMapInstance.invalidateSize();
    }
    window.addEventListener('resize', refreshGisSize);
    window.addEventListener('orientationchange', refreshGisSize);
    var watchNodes = [document.getElementById('gis-network'), document.getElementById('gis-map-wrapper')];
    if (window.MutationObserver) {
      watchNodes.forEach(function (node) {
        if (!node) return;
        new MutationObserver(refreshGisSize).observe(node, { attributes: true, attributeFilter: ['class', 'style'] });
      });
    }
    setTimeout(refreshGisSize, 80);
    setTimeout(refreshGisSize, 400);

  }

  window.gisFilterCategory = function (cat) {
    var sel = document.getElementById('gis-filter-dropdown');
    if (sel && sel.value !== cat && cat !== 'All') sel.value = cat;
    if (!gisMapInstance) return;
    /* The dropdown lists service names, the markers carry asset classes. */
    var CLASS_BY_OPTION = {
      'All Public Facilities': 'All',
      'All': 'All',
      'State Veterinary Polyclinic': 'Hospital',
      'Hospitals': 'Hospital',
      'Hospital': 'Hospital',
      'Registered Gaushala / Sanctuary': 'Shelter',
      'Shelters': 'Shelter',
      'Shelter': 'Shelter',
      'SPCA Canine Rescue Station': 'Shelter'
    };
    var wanted = CLASS_BY_OPTION[cat] || cat;
    var shown = 0;
    gisMarkers.forEach(function (m) {
      var match = wanted === 'All' || m.facilityData.cat.toLowerCase() === wanted.toLowerCase();
      if (match) { m.addTo(gisMapInstance); shown++; }
      else { gisMapInstance.removeLayer(m); }
    });
    gisNotify(wanted === 'All' ? ('Showing all ' + shown + ' mapped assets.') : ('Showing ' + shown + ' ' + wanted.toLowerCase() + ' asset(s).'), 'ok');
  };

  window.gisSearch = function (q) {
    q = (q || '').toLowerCase().trim();
    if (!gisMapInstance) return 0;
    var matched = [];
    gisMarkers.forEach(function (m) {
      var d = m.facilityData;
      var text = (d.name + ' ' + d.addr + ' ' + d.uid + ' ' + d.cat + ' ' + (d.pin || '')).toLowerCase();
      if (!q || text.indexOf(q) !== -1) {
        if (!gisMapInstance.hasLayer(m)) m.addTo(gisMapInstance);
        matched.push(m);
      } else if (gisMapInstance.hasLayer(m)) {
        gisMapInstance.removeLayer(m);
      }
    });
    if (matched.length > 0) {
      selectGisFacility(matched[0].facilityData);
      gisMapInstance.setView(matched[0].getLatLng(), 14);
      matched[0].openPopup();
    }
    if (!q) {
      gisNotify('Showing all ' + matched.length + ' mapped facilities.', 'ok');
    } else if (matched.length) {
      gisNotify(matched.length + ' facility/facilities match "' + q + '" — ' + matched[0].facilityData.name + ' selected.', 'ok');
    } else {
      /* never leave the map empty on a failed search */
      gisMarkers.forEach(function (m) { if (!gisMapInstance.hasLayer(m)) m.addTo(gisMapInstance); });
      gisNotify('No facilities match "' + q + '". Showing all ' + gisMarkers.length + ' facilities.', 'warn');
      return 0;
    }
    return matched.length;
  };

  window.gisFilterPin = function (pin) {
    pin = String(pin || '').trim();
    if (!pin) { window.gisSearch(''); return 0; }
    var digits = pin.replace(/[^0-9]/g, '');
    var fac = null;
    if (digits.length >= 2) {
      fac = VET_FACILITIES.find(function (f) {
        return (f.pin || '').indexOf(digits) !== -1 || (f.addr || '').indexOf(digits) !== -1;
      });
    }
    if (!fac) {
      fac = VET_FACILITIES.find(function (f) {
        return (f.name + ' ' + f.addr).toLowerCase().indexOf(pin.toLowerCase()) !== -1;
      });
    }
    if (fac) {
      gisNotify('PIN ' + pin + ' → ' + fac.name + ' (' + fac.uid + ').', 'ok');
      return window.gisSearch(fac.pin || fac.name.split(' ')[0]);
    }
    /* gisSearch reports the no-results message and restores every marker */
    return window.gisSearch(pin);
  };

  /* In-page feedback: fixed status element + the GIS status panel. */
  function gisNotify(msg, kind) {
    try {
      if (window.pslDesktopStatus) window.pslDesktopStatus(msg, kind);
      else if (window.pslToast) window.pslToast(msg, kind);
    } catch (_) {}
    var panel = document.getElementById('gis-status-text') || document.getElementById('gis-status-panel');
    if (panel) panel.textContent = 'GIS STATUS: ' + String(msg || '');
  }

  window.gisDetectLocation = function () {
    var btn = document.getElementById('gis-gps-btn');
    if (!navigator.geolocation) {
      gisNotify('Geolocation is not supported by this browser.');
      return;
    }
    if (btn) btn.innerHTML = '<span class="material-symbols-outlined text-[18px] animate-spin">sync</span> Locating...';
    navigator.geolocation.getCurrentPosition(function (pos) {
      var uLat = pos.coords.latitude;
      var uLng = pos.coords.longitude;
      if (btn) btn.innerHTML = '<span class="material-symbols-outlined text-[18px]">where_to_vote</span> Located';
      if (gisMapInstance) {
        if (gisUserLocationMarker) gisMapInstance.removeLayer(gisUserLocationMarker);
        gisUserLocationMarker = L.marker([uLat, uLng], {
          icon: L.divIcon({
            className: 'custom-gis-user-icon',
            html: '<div style="width:32px;height:32px;background:#2563eb;border-radius:50%;color:#fff;border:3px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 14px rgba(37,99,235,0.7);"><span class="material-symbols-outlined" style="font-size:16px;">person_pin</span></div>',
            iconSize: [32, 32],
            iconAnchor: [16, 16]
          })
        }).addTo(gisMapInstance);
        gisUserLocationMarker.bindPopup('<b>Your Current Location</b><br>Lat: ' + uLat.toFixed(4) + ', Lng: ' + uLng.toFixed(4)).openPopup();
        gisMapInstance.flyTo([uLat, uLng], 14);
      }
      gisNotify('Location detected: ' + uLat.toFixed(4) + ', ' + uLng.toFixed(4) + '.', 'ok');
    }, function () {
      if (btn) btn.innerHTML = '<span class="material-symbols-outlined text-[18px]">my_location</span> Detect GPS';
      if (gisMapInstance) gisMapInstance.flyTo([22.5867, 88.4178], 13);
      gisNotify('Could not detect GPS. Showing Kolkata municipal center.', 'warn');
    }, { timeout: 8000 });
  };

  window.gisNavigate = function () {
    var fac = currentSelectedFac;
    var banner = document.getElementById('gis-route-banner');
    var nameEl = document.getElementById('gis-route-facility-name');
    var metaEl = document.getElementById('gis-route-meta');
    var gmapsLink = document.getElementById('gis-google-maps-link');

    if (banner) banner.classList.remove('hidden');
    if (nameEl) nameEl.textContent = 'Route to ' + fac.name;
    if (metaEl) metaEl.textContent = fac.eta;
    if (gmapsLink) gmapsLink.href = 'https://www.google.com/maps/dir/?api=1&destination=' + fac.lat + ',' + fac.lng;

    if (gisMapInstance) {
      if (gisRoutePolyline) gisMapInstance.removeLayer(gisRoutePolyline);
      var startPt = gisUserLocationMarker ? gisUserLocationMarker.getLatLng() : [22.5645, 88.3433];
      var mid1 = [startPt.lat + (fac.lat - startPt.lat) * 0.35 + 0.004, startPt.lng + (fac.lng - startPt.lng) * 0.45];
      var mid2 = [startPt.lat + (fac.lat - startPt.lat) * 0.72, startPt.lng + (fac.lng - startPt.lng) * 0.82 - 0.003];
      var coords = [startPt, mid1, mid2, [fac.lat, fac.lng]];
      gisRoutePolyline = L.polyline(coords, {
        color: '#0f5a45',
        weight: 6,
        opacity: 0.9,
        dashArray: '8, 8'
      }).addTo(gisMapInstance);
      gisMapInstance.fitBounds(gisRoutePolyline.getBounds(), { padding: [50, 50] });
    }
    window.open('https://www.google.com/maps/dir/?api=1&destination=' + fac.lat + ',' + fac.lng, '_blank');
    gisNotify('Route to ' + fac.name + ' ready — ' + fac.eta + '.', 'ok');
  };

  window.gisDispatch = function () {
    var fac = currentSelectedFac || VET_FACILITIES[0];
    var record = {
      id: 'REF-' + Date.now(),
      at: new Date().toISOString(),
      uid: fac.uid,
      name: fac.name,
      category: fac.cat,
      pin: fac.pin || '',
      address: fac.addr,
      phone: fac.phone,
      eta: fac.eta,
      status: 'Dispatched (local record)'
    };
    var list = [];
    try {
      var raw = localStorage.getItem('psl_gis_dispatches');
      var parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) list = parsed;
    } catch (_) {}
    list.unshift(record);
    if (list.length > 50) list = list.slice(0, 50);
    try { localStorage.setItem('psl_gis_dispatches', JSON.stringify(list)); } catch (_) {}

    /* visible in-page confirmation in the GIS panel + status channel */
    var panel = document.getElementById('gis-status-text') || document.getElementById('gis-status-panel');
    if (panel) {
      panel.textContent = 'GIS STATUS: Referral ' + record.id + ' dispatched to ' + fac.name + ' (' + fac.uid + ') — ' + fac.eta + '.';
    }
    gisNotify('Referral ' + record.id + ' dispatched to ' + fac.name + ' (' + fac.uid + '). Saved locally; trauma bay alerted.', 'ok');
  };

  initGisLeaflet();
})();
</script>
`;

/**
 * Adds an id + inline handler to the first <button> whose inner text matches
 * `label`. Matching on the visible label keeps this working even when the
 * landing markup changes indentation or class names.
 */

/* ---------------------------------------------------------------------------
 * PashuSahay Multilingual Grid - 22 Official Eighth Schedule Indian Languages
 * ------------------------------------------------------------------------- */
const LANDING_I18N_SCRIPT = `
<script>
(function () {
  var D = document;
  var ALL_INDIAN_LANGS = [
    { code: "en", native: "English", name: "English" },
    { code: "bn", native: "বাংলা", name: "Bengali" },
    { code: "hi", native: "हिन्दी", name: "Hindi" },
    { code: "as", native: "অসমীয়া", name: "Assamese" },
    { code: "brx", native: "बड़ो", name: "Bodo" },
    { code: "doi", native: "डोगरी", name: "Dogri" },
    { code: "gu", native: "ગુજરાતી", name: "Gujarati" },
    { code: "kn", native: "ಕನ್ನಡ", name: "Kannada" },
    { code: "ks", native: "کٲشُر", name: "Kashmiri", dir: "rtl" },
    { code: "kok", native: "कोंकणी", name: "Konkani" },
    { code: "mai", native: "मैथिली", name: "Maithili" },
    { code: "ml", native: "മലയാളം", name: "Malayalam" },
    { code: "mni", native: "মৈতৈলোন্", name: "Manipuri" },
    { code: "mr", native: "मराठी", name: "Marathi" },
    { code: "ne", native: "नेपाली", name: "Nepali" },
    { code: "or", native: "ଓଡ଼ିଆ", name: "Odia" },
    { code: "pa", native: "ਪੰਜਾਬੀ", name: "Punjabi" },
    { code: "sa", native: "संस्कृतम्", name: "Sanskrit" },
    { code: "sat", native: "ᱥᱟᱱᱛᱟᱲᱤ", name: "Santali" },
    { code: "sd", native: "سنڌي", name: "Sindhi", dir: "rtl" },
    { code: "ta", native: "தமிழ்", name: "Tamil" },
    { code: "te", native: "తెలుగు", name: "Telugu" },
    { code: "ur", native: "اُردُو", name: "Urdu", dir: "rtl" }
  ];

  function isKnownLang(code) {
    return ALL_INDIAN_LANGS.some(function (l) { return l.code === code; });
  }
  function savedLang() {
    try {
      var s = localStorage.getItem('psl_lang');
      return (s && isKnownLang(s)) ? s : 'en';
    } catch (_) { return 'en'; }
  }

  var DICT = {
    bn: {
      "Home": "হোম", "Citizen Services": "নাগরিক সেবা", "Animal Rescue": "পশু উদ্ধার",
      "Veterinary Services": "ভেটেরিনারি সেবা", "Animal Health": "পশু স্বাস্থ্য",
      "GIS Map & Shelters": "জিআইএস ম্যাপ ও আশ্রয়", "Case Records": "কেস রেকর্ড",
      "Notices": "বিজ্ঞপ্তি", "Report Emergency": "জরুরি রিপোর্ট", "Login": "লগইন",
      "Helpdesk": "সহায়তা কেন্দ্র", "Search": "অনুসন্ধান", "Skip to Main Content": "মূল অংশে যান",
      "Report": "রিপোর্ট", "Nearby": "নিকটস্থ", "Cases": "কেসসমূহ", "My Cases": "আমার কেস",
      "Report Animal": "পশু রিপোর্ট করুন", "Track Cases": "কেস ট্র্যাক", "Vet Clinics": "পশু ক্লিনিক",
      "Gaushalas": "গৌশালা", "Call Squad": "উদ্ধারকারী দল", "Live Map": "লাইভ ম্যাপ",
      "Call Shelter": "আশ্রয় কল করুন", "Back": "পেছনে", "Continue": "পরবর্তী",
      "Emergency Helpline": "জরুরি হেল্পলাইন", "Change": "পরিবর্তন", "View all": "সব দেখুন", "Call 1962": "কল ১৯৬২",
      "Report Distress": "বিপদগ্রস্ত পশুর রিপোর্ট করুন", "Rescue Network": "উদ্ধার নেটওয়ার্ক",
      "Live Tracker": "লাইভ ট্র্যাকার", "RFID Lookup": "আরএফআইডি সন্ধান", "Portals": "পোর্টালসমূহ"
    },
    hi: {
      "Home": "होम", "Citizen Services": "नागरिक सेवाएँ", "Animal Rescue": "पशु बचाव",
      "Veterinary Services": "पशु चिकित्सा सेवाएँ", "Animal Health": "पशु स्वास्थ्य",
      "GIS Map & Shelters": "जीआईएस मैप व शेल्टर", "Case Records": "मामला रिकॉर्ड",
      "Notices": "सूचनाएँ", "Report Emergency": "आपातकालीन रिपोर्ट", "Login": "लॉग इन",
      "Helpdesk": "सहायता केंद्र", "Search": "खोजें", "Skip to Main Content": "मुख्य सामग्री पर जाएँ",
      "Report": "रिपोर्ट", "Nearby": "निकटतम", "Cases": "मामले", "My Cases": "मेरे मामले",
      "Report Animal": "पशु रिपोर्ट करें", "Track Cases": "मामले ट्रैक", "Vet Clinics": "पशु चिकित्सा क्लिनिक",
      "Gaushalas": "गौशाला", "Call Squad": "दल को कॉल करें", "Live Map": "लाइव मैप",
      "Call Shelter": "आश्रय को कॉल करें", "Back": "वापस", "Continue": "आगे",
      "Emergency Helpline": "आपात हेल्पलाइन", "Change": "बदलें", "View all": "सब देखें", "Call 1962": "कॉल 1962",
      "Report Distress": "संकटग्रस्त पशु की रिपोर्ट करें", "Rescue Network": "बचाव नेटवर्क",
      "Live Tracker": "लाइव ट्रैकर", "RFID Lookup": "आरएफआईडी खोज", "Portals": "पोर्टल"
    },
    as: {
      "Home": "গৃহ", "Citizen Services": "নাগৰিক সেৱা", "Animal Rescue": "পশু উদ্ধাৰ",
      "Veterinary Services": "পশু চিকিৎসা সেৱা", "Animal Health": "পশু স্বাস্থ্য",
      "GIS Map & Shelters": "জিআইএছ মানচিত্ৰ", "Case Records": "কেচ ৰেকৰ্ড",
      "Notices": "জাননীসমূহ", "Report Emergency": "জৰুৰী ৰিপৰ্ট", "Login": "লগ ইন",
      "Helpdesk": "সহায়তা কেন্দ্ৰ", "Search": "সন্ধান কৰক", "Report": "ৰিপৰ্ট",
      "Nearby": "ওচৰৰ", "Cases": "কেচসমূহ", "My Cases": "মোৰ কেচ",
      "Report Animal": "পশু ৰিপৰ্ট দিয়ক", "Call 1962": "কল ১৯৬২", "Back": "উভতি যাওক",
      "Report Distress": "বিপদাপন্ন পশুৰ ৰিপৰ্ট দিয়ক", "Live Tracker": "লাইভ ট্ৰেকাৰ", "Portals": "পৰ্টেলসমূহ"
    },
    gu: {
      "Home": "હોમ", "Citizen Services": "નાગરિક સેવાઓ", "Animal Rescue": "પશુ બચાવ",
      "Veterinary Services": "પશુ ચિકિત્સા સેવાઓ", "Animal Health": "પશુ આરોગ્ય",
      "GIS Map & Shelters": "જીઆઇએસ નકશો", "Case Records": "કેસ રેકોર્ડ્સ",
      "Notices": "સૂચનાઓ", "Report Emergency": "કટોકટી રિપોર્ટ", "Login": "લૉગ ઇન",
      "Helpdesk": "હેલ્પડેસ્ક", "Search": "શોધો", "Report": "રિપોર્ટ",
      "Nearby": "નજીકની", "Cases": "કેસો", "My Cases": "મારા કેસો",
      "Report Animal": "પશુ રિપોર્ટ કરો", "Call 1962": "કૉલ 1962", "Back": "પાછા",
      "Report Distress": "મુશ્કેલીમાં મુકાયેલા પશુની જાણ કરો", "Live Tracker": "લાઇવ ટ્રેકર", "Portals": "પોર્ટલ્સ"
    },
    kn: {
      "Home": "ಮುಖಪುಟ", "Citizen Services": "ನಾಗರಿಕ ಸೇವೆಗಳು", "Animal Rescue": "ಪ್ರಾಣಿ ರಕ್ಷಣೆ",
      "Veterinary Services": "ಪಶುವೈದ್ಯಕೀಯ ಸೇವೆಗಳು", "Animal Health": "ಪ್ರಾಣಿ ಆರೋಗ್ಯ",
      "GIS Map & Shelters": "ಜಿಐಎಸ್ ನಕ್ಷೆ", "Case Records": "ಪ್ರಕರಣ ದಾಖಲೆಗಳು",
      "Notices": "ಸೂಚನೆಗಳು", "Report Emergency": "ತುರ್ತು ವರದಿ", "Login": "ಲಾಗಿನ್",
      "Helpdesk": "ಸಹಾಯ ಕೇಂದ್ರ", "Search": "ಹುಡುಕಿ", "Report": "ವರದಿ",
      "Nearby": "ಹತ್ತಿರದ", "Cases": "ಪ್ರಕರಣಗಳು", "My Cases": "ನನ್ನ ಪ್ರಕರಣಗಳು",
      "Report Animal": "ಪ್ರಾಣಿ ವರದಿ ಮಾಡಿ", "Call 1962": "ಕರೆ 1962", "Back": "ಹಿಂದೆ",
      "Report Distress": "ಸಂಕಷ್ಟದಲ್ಲಿರುವ ಪ್ರಾಣಿಯನ್ನು ವರದಿ ಮಾಡಿ", "Live Tracker": "ಲೈವ್ ಟ್ರ್ಯಾಕರ್", "Portals": "ಪೋರ್ಟಲ್‌ಗಳು"
    },
    ml: {
      "Home": "ഹോം", "Citizen Services": "പൗര സേവനങ്ങൾ", "Animal Rescue": "മൃഗ സംരക്ഷണം",
      "Veterinary Services": "വെറ്ററിനറി സേവനങ്ങൾ", "Animal Health": "മൃഗാരോഗ്യം",
      "GIS Map & Shelters": "ജിഐഎസ് മാപ്പ്", "Case Records": "കേസ് റെക്കോർഡുകൾ",
      "Notices": "അറിയിപ്പുകൾ", "Report Emergency": "അടിയന്തര റിപ്പോർട്ട്", "Login": "ലോഗിൻ",
      "Helpdesk": "സഹായകേന്ദ്രം", "Search": "തിരയുക", "Report": "റിപ്പോർട്ട്",
      "Nearby": "സമീപമുള്ള", "Cases": "കേസുകൾ", "My Cases": "എന്റെ കേസുകൾ",
      "Report Animal": "മൃഗത്തെ റിപ്പോർട്ട് ചെയ്യുക", "Call 1962": "വിളിക്കുക 1962", "Back": "പിന്നോട്ട്",
      "Report Distress": "ദുരിതത്തിലായ മൃഗത്തെ റിപ്പോർട്ട് ചെയ്യുക", "Live Tracker": "തത്സമയ ട്രാക്കർ", "Portals": "പോർട്ടലുകൾ"
    },
    mr: {
      "Home": "मुख्यपृष्ठ", "Citizen Services": "नागरी सेवा", "Animal Rescue": "प्राणी बचाव",
      "Veterinary Services": "पशुवैद्यकीय सेवा", "Animal Health": "प्राणी आरोग्य",
      "GIS Map & Shelters": "जीआयएस नकाशा", "Case Records": "केस नोंदी",
      "Notices": "सूचना", "Report Emergency": "तातडीची तक्रार", "Login": "लॉगिन",
      "Helpdesk": "मदत केंद्र", "Search": "शोधा", "Report": "नोंदवा",
      "Nearby": "जवळपास", "Cases": "केसेस", "My Cases": "माझे केसेस",
      "Report Animal": "प्राणी नोंदवा", "Call 1962": "कॉल 1962", "Back": "मागे",
      "Report Distress": "जखमी प्राण्याची नोंद करा", "Live Tracker": "थेट ट्रॅकर", "Portals": "पोर्टल्स"
    },
    or: {
      "Home": "ମୁଖ୍ୟ ପୃଷ୍ଠା", "Citizen Services": "ନାଗରିକ ସେବା", "Animal Rescue": "ପଶୁ ଉଦ୍ଧାର",
      "Veterinary Services": "ପଶୁ ଚିକିତ୍ସା ସେବା", "Animal Health": "ପଶୁ ସ୍ୱାସ୍ଥ୍ୟ",
      "GIS Map & Shelters": "ଜିଆଇଏସ୍ ମାନଚିତ୍ର", "Case Records": "କେସ୍ ରେକର୍ଡ",
      "Notices": "ବିଜ୍ଞପ୍ତି", "Report Emergency": "ଜରୁରୀକାଳୀନ ରିପୋର୍ଟ", "Login": "ଲଗଇନ୍",
      "Helpdesk": "ସାହାଯ୍ୟ କେନ୍ଦ୍ର", "Search": "ଖୋଜନ୍ତୁ", "Report": "ରିପୋର୍ଟ",
      "Nearby": "ନିକଟବର୍ତ୍ତୀ", "Cases": "କେସ୍", "My Cases": "ମୋର କେସ୍",
      "Report Animal": "ପଶୁ ରିପୋର୍ଟ କରନ୍ତୁ", "Call 1962": "କଲ୍ ୧୯୬୨", "Back": "ପଛକୁ",
      "Report Distress": "ଆହତ ପଶୁଙ୍କ ରିପୋର୍ଟ ଦାଖଲ କରନ୍ତୁ", "Live Tracker": "ଲାଇଭ୍ ଟ୍ରାକର୍", "Portals": "ପୋର୍ଟାଲ୍"
    },
    pa: {
      "Home": "ਮੁੱਖ ਪੰਨਾ", "Citizen Services": "ਨਾਗਰਿਕ ਸੇਵਾਵਾਂ", "Animal Rescue": "ਜਾਨਵਰ ਬਚਾਅ",
      "Veterinary Services": "ਵੈਟਰਨਰੀ ਸੇਵਾਵਾਂ", "Animal Health": "ਜਾਨਵਰਾਂ ਦੀ ਸਿਹਤ",
      "GIS Map & Shelters": "ਜੀਆਈਐਸ ਨਕਸ਼ਾ", "Case Records": "ਕੇਸ ਰਿਕਾਰਡ",
      "Notices": "ਨੋਟਿਸ", "Report Emergency": "ਐਮਰਜੈਂਸੀ ਰਿਪੋਰਟ", "Login": "ਲਾਗਇਨ",
      "Helpdesk": "ਸਹਾਇਤਾ ਡੈਸਕ", "Search": "ਖੋਜੋ", "Report": "ਰਿਪੋਰਟ",
      "Nearby": "ਨੇੜੇ", "Cases": "ਕੇਸ", "My Cases": "ਮੇਰੇ ਕੇਸ",
      "Report Animal": "ਜਾਨਵਰ ਦੀ ਰਿਪੋਰਟ ਕਰੋ", "Call 1962": "ਕਾਲ 1962", "Back": "ਪਿੱਛੇ",
      "Report Distress": "ਜ਼ਖਮੀ ਜਾਨਵਰ ਦੀ ਰਿਪੋਰਟ ਕਰੋ", "Live Tracker": "ਲਾਈਵ ਟਰੈਕਰ", "Portals": "ਪੋਰਟਲ"
    },
    ta: {
      "Home": "முகப்பு", "Citizen Services": "குடிமக்கள் சேவைகள்", "Animal Rescue": "விலங்கு மீட்பு",
      "Veterinary Services": "கால்நடை சேவைகள்", "Animal Health": "விலங்கு நலம்",
      "GIS Map & Shelters": "ஜிஐஎஸ் வரைபடம்", "Case Records": "வழக்கு பதிவுகள்",
      "Notices": "அறிவிப்புகள்", "Report Emergency": "அவசர புகார்", "Login": "உள்நுழைக",
      "Helpdesk": "உதவி மையம்", "Search": "தேடுக", "Report": "புகார்",
      "Nearby": "அருகில்", "Cases": "வழக்குகள்", "My Cases": "எனது வழக்குகள்",
      "Report Animal": "விலங்கு புகார் செய்க", "Call 1962": "அழைக்கவும் 1962", "Back": "பின்செல்க",
      "Report Distress": "பாதிக்கப்பட்ட விலங்கை பதிவு செய்க", "Live Tracker": "நேரடி கண்காணிப்பு", "Portals": "போர்ட்டல்கள்"
    },
    te: {
      "Home": "హోమ్", "Citizen Services": "పౌర సేవలు", "Animal Rescue": "జంతు రక్షణ",
      "Veterinary Services": "పశువైద్య సేవలు", "Animal Health": "జంతు ఆరోగ్యం",
      "GIS Map & Shelters": "జిఐఎస్ మ్యాప్", "Case Records": "కేసు రికార్డులు",
      "Notices": "నోటీసులు", "Report Emergency": "అత్యవసర నివేదిక", "Login": "లాగిన్",
      "Helpdesk": "సహాయ కేంద్రం", "Search": "శోధించండి", "Report": "నివేదిక",
      "Nearby": "సమీపంలో", "Cases": "కేసులు", "My Cases": "నా కేసులు",
      "Report Animal": "జంతువును నివేదించండి", "Call 1962": "కాల్ 1962", "Back": "వెనుకకు",
      "Report Distress": "గాయపడిన జంతువును నివేదించండి", "Live Tracker": "లైవ్ ట్రాకర్", "Portals": "పోర్టల్స్"
    },
    ur: {
      "Home": "ہوم", "Citizen Services": "شہری خدمات", "Animal Rescue": "جانوروں کا بچاؤ",
      "Veterinary Services": "ویٹرنری خدمات", "Animal Health": "جانوروں کی صحت",
      "GIS Map & Shelters": "جی آئی ایس نقشہ", "Case Records": "کیس ریکارڈز",
      "Notices": "نوٹسز", "Report Emergency": "ایمرجنسی رپورٹ", "Login": "لاگ ان",
      "Helpdesk": "ہیلپ ڈیسک", "Search": "تلاش کریں", "Report": "رپورٹ",
      "Nearby": "قریبی", "Cases": "کیسز", "My Cases": "میرے کیسز",
      "Report Animal": "جانور کی اطلاع دیں", "Call 1962": "کال 1962", "Back": "واپس",
      "Report Distress": "زخمی جانور کی اطلاع درج کریں", "Live Tracker": "لائیو ٹریکر", "Portals": "پورٹلز"
    }
  };

  function lastTextNode(el) {
    var walker = D.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var node, last = null;
    while ((node = walker.nextNode())) { if ((node.nodeValue || '').trim()) last = node; }
    return last;
  }

  function applyLang(code) {
    if (!code) code = 'en';
    var map = DICT[code] || (code === 'en' ? {} : DICT.hi || {});
    var nodes = D.querySelectorAll('a, button, span, p, h1, h2, h3, h4');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest('#psl-22-modal-overlay') || el.closest('#psl-toast-stack')) continue;
      if (el.children.length > 2) continue;
      var node = lastTextNode(el);
      if (!node) continue;
      var en = el.getAttribute('data-psl-en');
      if (!en) {
        var raw = (node.nodeValue || '').trim();
        if (!raw) continue;
        if (!DICT.bn[raw] && !DICT.hi[raw]) continue;
        en = raw;
        el.setAttribute('data-psl-en', en);
      }
      if (code === 'en') {
        node.nodeValue = en;
      } else {
        node.nodeValue = map[en] || en;
      }
    }

    var langObj = ALL_INDIAN_LANGS.find(function (l) { return l.code === code; });
    if (langObj) {
      D.documentElement.lang = code;
      D.documentElement.dir = langObj.dir || 'ltr';
    }

    try {
      localStorage.setItem('psl_lang', code);
    } catch (_) {}

    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'psl-language-change', lang: code }, '*');
      }
    } catch (_) {}

    var moreBtns = D.querySelectorAll('#psl-lang-more, .psl-lang-22-trigger');
    moreBtns.forEach(function (btn) {
      if (langObj && code !== 'en' && code !== 'hi' && code !== 'bn') {
        btn.innerHTML = '🌐 ' + langObj.native + ' ▾';
      } else {
        btn.innerHTML = '🌐 22 Languages ▾';
      }
    });

    var btns = D.querySelectorAll('button');
    btns.forEach(function (b) {
      var txt = (b.textContent || '').trim();
      if (txt === 'English' || txt === 'EN') {
        var act = code === 'en';
        b.classList.toggle('font-bold', act);
        b.setAttribute('aria-pressed', act ? 'true' : 'false');
      } else if (txt === 'বাংলা') {
        var act = code === 'bn';
        b.classList.toggle('font-bold', act);
        b.setAttribute('aria-pressed', act ? 'true' : 'false');
      } else if (txt === 'हिन्दी' || txt === 'हिं') {
        var act = code === 'hi';
        b.classList.toggle('font-bold', act);
        b.setAttribute('aria-pressed', act ? 'true' : 'false');
      }
    });
  }

  window.pslSetLang = applyLang;

  window.pslOpen22Modal = function () {
    var old = D.getElementById('psl-22-modal-overlay');
    if (old) old.remove();

    var overlay = D.createElement('div');
    overlay.id = 'psl-22-modal-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(5,26,20,0.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:16px;animation:pslFadeIn .18s ease-out;';

    var card = D.createElement('div');
    card.style.cssText = 'background:#ffffff;color:#0f172a;border-radius:20px;max-width:560px;width:100%;max-height:86vh;display:flex;flex-direction:column;box-shadow:0 25px 60px -12px rgba(0,0,0,0.5),0 0 0 1px rgba(15,74,60,0.2);overflow:hidden;font-family:system-ui,-apple-system,sans-serif;position:relative;animation:pslScaleUp .2s ease-out;';

    var cur = savedLang();

    card.innerHTML = [
      '<style>',
      '  #psl-grid-22::-webkit-scrollbar { display: block !important; width: 6px !important; }',
      '  #psl-grid-22::-webkit-scrollbar-track { background: #f1f5f9 !important; border-radius: 99px !important; }',
      '  #psl-grid-22::-webkit-scrollbar-thumb { background: #1f6f4a !important; border-radius: 99px !important; }',
      '  #psl-grid-22 { scrollbar-width: thin !important; scrollbar-color: #1f6f4a #f1f5f9 !important; scroll-behavior: smooth !important; -webkit-overflow-scrolling: touch; }',
      '  @keyframes pslFadeIn { from { opacity: 0; } to { opacity: 1; } }',
      '  @keyframes pslScaleUp { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }',
      '</style>',
      '<div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;background:linear-gradient(180deg,#ffffff 0%,#f8fafc 100%);">',
      '  <div style="flex:1;">',
      '    <div style="font-weight:800;font-size:16px;color:#0a332a;display:flex;align-items:center;gap:8px;">',
      '      <span style="font-size:18px;">🇮🇳</span>',
      '      <span>Official Languages of India • ভারতীয় ভাষাসমূহ</span>',
      '    </div>',
      '    <div style="font-size:11.5px;color:#475569;margin-top:2px;">Eighth Schedule • 22 Official Languages + English • Instant Live Translation</div>',
      '  </div>',
      '  <button id="psl-close-22" style="background:#e2e8f0;border:none;width:32px;height:32px;border-radius:10px;font-weight:700;cursor:pointer;color:#334155;display:grid;place-items:center;font-size:14px;transition:all .15s;" title="Close">✕</button>',
      '</div>',
      '<div style="padding:12px 20px 8px;background:#f8fafc;border-bottom:1px solid #f1f5f9;">',
      '  <div style="position:relative;">',
      '    <input id="psl-search-22" type="text" placeholder="🔍 Search language (e.g. বাংলা, Hindi, Tamil, Odia, Gujarati)..." style="width:100%;padding:10px 14px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:13px;outline:none;background:#ffffff;box-sizing:border-box;transition:border-color .15s;" />',
      '  </div>',
      '  <div style="display:flex;gap:6px;margin-top:8px;overflow-x:auto;padding-bottom:2px;font-size:11px;" id="psl-quick-pills">',
      '    <button type="button" data-filter="" style="padding:3px 10px;border-radius:6px;border:1px solid #0f766e;background:#0f766e;color:#fff;font-weight:700;cursor:pointer;">All (23)</button>',
      '    <button type="button" data-filter="bn" style="padding:3px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:600;cursor:pointer;">বাংলা</button>',
      '    <button type="button" data-filter="hi" style="padding:3px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:600;cursor:pointer;">हिन्दी</button>',
      '    <button type="button" data-filter="en" style="padding:3px 10px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:600;cursor:pointer;">English</button>',
      '  </div>',
      '</div>',
      '<div id="psl-grid-22" style="padding:12px 20px 16px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:9px;max-height:50vh;">',
      '</div>',
      '<div style="padding:11px 20px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:11px;color:#475569;display:flex;justify-content:space-between;align-items:center;">',
      '  <span style="display:flex;align-items:center;gap:5px;"><span>🛡️</span> <b>PashuSahay Sovereign Grid</b></span>',
      '  <span style="font-weight:700;color:#0f766e;">Toll-Free 24×7: 1962</span>',
      '</div>'
    ].join('');

    overlay.appendChild(card);
    D.body.appendChild(overlay);

    var grid = card.querySelector('#psl-grid-22');
    var input = card.querySelector('#psl-search-22');
    var closeBtn = card.querySelector('#psl-close-22');
    var pills = card.querySelectorAll('#psl-quick-pills button');

    function renderList(filter) {
      grid.innerHTML = '';
      var q = (filter || '').toLowerCase().trim();
      ALL_INDIAN_LANGS.forEach(function (lang) {
        if (q && lang.name.toLowerCase().indexOf(q) === -1 && lang.native.toLowerCase().indexOf(q) === -1 && lang.code.indexOf(q) === -1) return;
        var btn = D.createElement('button');
        var isActive = cur === lang.code;
        btn.type = 'button';
        btn.style.cssText = 'padding:10px 12px;border-radius:12px;border:1.5px solid ' + (isActive ? '#0f766e' : '#e2e8f0') + ';background:' + (isActive ? '#0f766e' : '#ffffff') + ';color:' + (isActive ? '#ffffff' : '#0f172a') + ';text-align:left;cursor:pointer;transition:all 0.15s ease;display:flex;flex-direction:column;gap:3px;box-shadow:' + (isActive ? '0 4px 12px rgba(15,118,110,0.25)' : 'none') + ';';
        btn.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;"><span style="font-weight:700;font-size:13.5px;line-height:1.2;">' + lang.native + '</span>' + (isActive ? '<span style="font-size:12px;font-weight:800;">✓</span>' : '') + '</div><span style="font-size:10.5px;' + (isActive ? 'color:#ccfbf1;' : 'color:#64748b;') + '">' + lang.name + '</span>';
        btn.onclick = function () {
          applyLang(lang.code);
          overlay.remove();
        };
        grid.appendChild(btn);
      });
    }

    pills.forEach(function(pill) {
      pill.onclick = function() {
        var code = pill.getAttribute('data-filter');
        if (code) {
          applyLang(code);
          overlay.remove();
        } else {
          input.value = '';
          renderList('');
        }
      };
    });

    renderList('');
    input.focus();
    input.oninput = function () { renderList(input.value); };
    closeBtn.onclick = function () { overlay.remove(); };
    overlay.onclick = function (e) { if (e.target === overlay) overlay.remove(); };
  };

  window.addEventListener('message', function (e) {
    var d = e && e.data;
    if (!d || d.type !== 'psl-language-change' || !d.lang) return;
    // Only trust messages from our own same-origin parent/frames.
    if (!e.origin || e.origin !== window.location.origin) return;
    if (e.source && e.source !== window.parent && e.source !== window) {
      var trusted = false;
      try {
        var frames = D.querySelectorAll('iframe');
        for (var i = 0; i < frames.length; i++) {
          if (frames[i].contentWindow === e.source) { trusted = true; break; }
        }
      } catch (_) {}
      if (!trusted) return;
    }
    if (!isKnownLang(d.lang)) return;
    applyLang(d.lang);
  });

  function applySavedLang() {
    var saved = savedLang();
    if (saved !== 'en') applyLang(saved);
  }
  D.addEventListener('DOMContentLoaded', applySavedLang);
  setTimeout(applySavedLang, 200);

})();
</script>
`;

function tagButton(doc, label, id, handler) {
  const re = /<button([^>]*)>([\s\S]*?)<\/button>/g;
  return doc.replace(re, (match, attrs, inner) => {
    if (inner.indexOf(label) === -1) return match;
    if (attrs.indexOf('id=') !== -1) return match;
    return '<button id="' + id + '"' + attrs + ' onclick="' + handler + '">' + inner + '</button>';
  });
}

// Inject a chunk right before the *real* closing </body>. Some embedded docs
// (login window builders) contain the literal text "</body>" inside inline
// <script> strings, so a plain first-match replace would drop the bridge
// inside a JS string and the whole bridge would never execute.
function injectBeforeBody(doc, chunk) {
  const idx = doc.lastIndexOf('</body>');
  if (idx === -1) return doc + chunk;
  return doc.slice(0, idx) + chunk + doc.slice(idx);
}

function enhanceDesktopDoc(rawHtml) {
  // Match the *evaluated* DESKTOP_HTML string (plain quotes, not the escaped
  // source form). The old regex looked for backslash-quote and never matched,
  // which left the header language buttons dead and omitted the 22-lang trigger.
  let doc = rawHtml.replace(
    'class="hover:underline">हिन्दी</button><span>/</span><button class="font-bold underline">English</button>',
    'class="hover:underline" onclick="window.pslSetLang && window.pslSetLang(\'hi\')">हिन्दी</button><span>/</span><button class="hover:underline" onclick="window.pslSetLang && window.pslSetLang(\'bn\')">বাংলা</button><span>/</span><button class="font-bold underline" onclick="window.pslSetLang && window.pslSetLang(\'en\')">English</button><span>/</span><button type="button" class="hover:underline psl-lang-22-trigger" style="background:rgba(255,255,255,0.18);padding:2px 8px;border-radius:6px;font-size:11px;font-weight:600;border:1px solid rgba(255,255,255,0.3);color:#fff;cursor:pointer;" onclick="window.pslOpen22Modal && window.pslOpen22Modal()">🌐 22 Languages ▾</button>'
  );
  // Inject Leaflet head
  doc = doc.replace('</head>', GIS_HEAD_INJECTIONS + '</head>');

  // Replace gradient box with real map container
  const boxTarget = '<div class="w-full h-[420px] bg-cover bg-center relative" data-location="Kolkata, India" style="background:linear-gradient(135deg,#0b352a 0%,#0f4a3c 45%,#2f9e7e 100%)">';
  doc = doc.replace(boxTarget, GIS_MAP_CONTAINER_REPLACEMENT);

  // Inspector element IDs
  doc = doc.replace('UID: WB-VET-0091</span>', 'UID: WB-VET-0091</span>');
  doc = doc.replace('Salt Lake State Veterinary Polyclinic</h3>', '<span id="gis-inspect-name">Salt Lake State Veterinary Polyclinic</span></h3>');
  doc = doc.replace('Ward 31, Bidhannagar, North 24 Parganas</p>', '<span id="gis-inspect-addr">Ward 31, Bidhannagar, North 24 Parganas</span></p>');
  doc = doc.replace('24×7 Trauma &amp; In-patient Facility</span>', '<span id="gis-inspect-hours">24×7 Trauma &amp; In-patient Facility</span></span>');
  doc = doc.replace('4 On-call Surgeons, 6 Veterinary Technicians</span>', '<span id="gis-inspect-staff">4 On-call Surgeons, 6 Veterinary Technicians</span></span>');
  doc = doc.replace('Oxygen Support, Digital X-Ray, Large Animal Hydraulic Hoist</span>', '<span id="gis-inspect-cap">Oxygen Support, Digital X-Ray, Large Animal Hydraulic Hoist</span></span>');
  doc = doc.replace('+91 33 2337 4102 / Ext 14</span>', '<a id="gis-inspect-phone-link" href="tel:03323374102" class="hover:underline text-primary font-bold"><span id="gis-inspect-phone">+91 33 2337 4102 / Ext 14</span></a></span>');
  doc = doc.replace('UID: WB-VET-0091', '<span id="gis-inspect-uid">UID: WB-VET-0091</span>');

  // Buttons
  doc = tagButton(doc, 'Get Route Navigation', 'gis-btn-route', 'window.gisNavigate && window.gisNavigate()');
  doc = tagButton(doc, 'Dispatch Referral Case Here', 'gis-btn-dispatch', 'window.gisDispatch && window.gisDispatch()');
  doc = tagButton(doc, 'VETERINARY DIRECTORY', 'vet-protocol-btn', "try{parent.postMessage({type:'psl-open-login',role:'BVSc Vet'},'*')}catch(_){}");

  // Search and filters
  doc = doc.replace('placeholder="Search by District or City (e.g. Kolkata, Anand, New Delhi)" type="text">', 'id="gis-search-box" oninput="window.gisSearch && window.gisSearch(this.value)" placeholder="Search by District or City (e.g. Kolkata, Anand, New Delhi)" type="text">');
  doc = doc.replace('placeholder="Postal PIN Code" type="text">', 'id="gis-pin-box" oninput="window.gisFilterPin && window.gisFilterPin(this.value)" placeholder="Postal PIN Code" type="text">');
  doc = doc.replace('<select class="w-full px-3 py-2.5 bg-surface rounded text-body-md font-body-md text-on-surface focus:outline-none">', '<select id="gis-filter-dropdown" onchange="window.gisFilterCategory && window.gisFilterCategory(this.value)" class="w-full px-3 py-2.5 bg-surface rounded text-body-md font-body-md text-on-surface focus:outline-none">');
  doc = tagButton(doc, 'Detect GPS', 'gis-gps-btn', 'window.gisDetectLocation && window.gisDetectLocation()');
  // Inject script before the real </body>
  doc = injectBeforeBody(doc, LANDING_BRIDGE_SCRIPT + LANDING_I18N_SCRIPT + LANDING_DESKTOP_SCRIPT + LANDING_AI_LANG_SCRIPT + GIS_MAP_SCRIPT);
  return doc;
}

// The embedded Anaya / Arjun chat boxes follow the same language table as the
// dashboard assistant. This script runs inside each landing iframe: it swaps
// the greeting, input placeholder and quick-action chips when the language
// selector changes (the voice already follows psl_lang in pslVoiceLang).
const LANDING_AI_LANG_SCRIPT = `
<script>
(function () {
  var UI = ${JSON.stringify(AI_CHAT_UI)};
  var FALLBACK = ${JSON.stringify(AI_CHAT_UI_FALLBACK)};
  function lang() {
    try { return String(localStorage.getItem('psl_lang') || 'en').toLowerCase(); } catch (e) { return 'en'; }
  }
  function table() {
    var code = lang();
    return UI[code] || UI[FALLBACK[code]] || UI.en;
  }
  function setText(el, text) { if (el && text) el.textContent = text; }
  function localizeGreeting(slot) {
    var box = document.getElementById(slot === 1 ? 'ai-msgs-m' : 'ai-msgs-f');
    if (!box) return;
    // A real conversation is never rewritten; only the lone opening bubble.
    if (box.querySelector('.ai-bubble-u')) return;
    var bubbles = box.querySelectorAll('.ai-bubble-b');
    if (bubbles.length !== 1) return;
    var bubble = bubbles[0];
    var code = lang();
    // English keeps the original persona greeting from the page markup.
    if (code === 'en' && !bubble.getAttribute('data-psl-greet')) return;
    var t = table();
    var text = slot === 1 ? t.greetings.Arjun : t.greetings.Anaya;
    if (!text || bubble.getAttribute('data-psl-greet') === text) return;
    // Rebuild the bubble so the speaker button captures the new text too.
    var fresh = document.createElement('div');
    fresh.className = 'ai-bubble-b';
    fresh.setAttribute('data-psl-greet', text);
    fresh.innerHTML = window.pslRenderMd ? window.pslRenderMd(text) : String(text).replace(/</g, '&lt;');
    if (bubble.parentNode) bubble.parentNode.replaceChild(fresh, bubble);
  }
  function apply() {
    var t = table();
    ['ai-input-f', 'ai-input-m'].forEach(function (id) {
      var input = document.getElementById(id);
      if (input) input.placeholder = t.placeholder;
    });
    [document.getElementById('ai-chat-f'), document.getElementById('ai-chat-m')].forEach(function (panel) {
      if (!panel) return;
      setText(panel.querySelector('a[data-path="report-an-animal"]'), t.reportEmergency);
      setText(panel.querySelector('a[data-path="case-records"]'), t.trackCase);
      setText(panel.querySelector('a[href="tel:1962"]'), t.call);
    });
    localizeGreeting(0);
    localizeGreeting(1);
  }
  function hook() {
    var original = window.pslSetLang;
    if (typeof original === 'function' && !original.__pslAiLang) {
      var wrapped = function () {
        var result = original.apply(this, arguments);
        setTimeout(apply, 0);
        return result;
      };
      wrapped.__pslAiLang = true;
      window.pslSetLang = wrapped;
    }
    // Mobile view swaps language with its own handler, so also re-localise the
    // chat after any language control is clicked.
    document.addEventListener('click', function (event) {
      var el = event.target && event.target.closest ? event.target.closest('[data-lang], .lang-quick, .psl-lang-22-trigger, #psl-22-modal-overlay button, #btn-all-langs') : null;
      if (!el) return;
      setTimeout(apply, 60);
      setTimeout(apply, 350);
    }, true);
    apply();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(hook, 0); });
  } else {
    setTimeout(hook, 0);
  }
  window.addEventListener('psl-language-change', apply);
  window.addEventListener('message', function (e) {
    var d = e && e.data;
    if (d && typeof d === 'object' && d.type === 'psl-language-change') {
      setTimeout(apply, 0);
      setTimeout(apply, 250);
    }
  });
  window.addEventListener('storage', function (e) { if (!e.key || e.key === 'psl_lang') apply(); });
  setTimeout(apply, 700);
  setTimeout(apply, 1900);
  window.pslAiLocalizeChat = apply;
})();
</script>
`;

const DESKTOP_DOC = injectBeforeBody(
  enhanceDesktopDoc(DESKTOP_HTML).replace(
    "</head>",
    SMOOTH_SCROLL_HIDE_SCROLLBAR_STYLE + "</head>"
  ).replace(
    '<span class="material-symbols-outlined text-[20px]">e911_emergency</span>Report Emergency</a>',
    '<span class="material-symbols-outlined text-[20px]">e911_emergency</span>Report Emergency</a>' +
      DESKTOP_LOGIN_BUTTON
  ),
  LOGIN_BRIDGE_SCRIPT
);
const MOBILE_DOC = injectBeforeBody(
  MOBILE_HTML.replace(
    "</head>",
    SMOOTH_SCROLL_HIDE_SCROLLBAR_STYLE + "</head>"
  ).replace(
    "<span>REPORT AN ANIMAL NOW</span>\n        </button>",
    "<span>REPORT AN ANIMAL NOW</span>\n        </button>" + MOBILE_LOGIN_BUTTON
  ),
  LOGIN_BRIDGE_SCRIPT + LANDING_BRIDGE_SCRIPT + LANDING_I18N_SCRIPT + LANDING_MOBILE_SCRIPT + LANDING_AI_LANG_SCRIPT
);

/** Mobile/tablet => true, desktop => false. Live viewport ke hisaab se. */
function detectMobile() {
  if (typeof window === "undefined") return false;

  // Manual override: ?view=desktop or ?view=mobile. This app is hash-routed,
  // so the override may live in the real query string or after the hash
  // (e.g. #/dashboard?view=desktop). Check both, in that order.
  try {
    const hashQuery = (window.location.hash || "").split("?")[1] || "";
    const searchView = new URLSearchParams(window.location.search).get("view");
    const hashView = new URLSearchParams(hashQuery).get("view");
    const view = searchView || hashView;
    if (view === "desktop") return false;
    if (view === "mobile") return true;
  } catch (e) { /* ignore */ }

  const width = window.innerWidth || document.documentElement.clientWidth || 0;
  if (width <= 900) return true;

  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const uaMobile =
    /Android|iPhone|iPad|iPod|Mobile|Tablet|Silk|Kindle|Opera Mini|IEMobile|Windows Phone|webOS|BlackBerry/i.test(
      ua
    );
  const touchPoints =
    (typeof navigator !== "undefined" && navigator.maxTouchPoints) || 0;
  const iPadOnMac = /Macintosh/i.test(ua) && touchPoints > 1;

  let coarse = false;
  try {
    coarse = window.matchMedia("(pointer: coarse)").matches;
  } catch (e) {
    /* ignore */
  }

  // Touch devices that are not full desktop width keep the mobile view.
  if ((uaMobile || iPadOnMac || coarse) && width <= 1180) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Bridge: login doc iframe er bhitor theke parent (React) e event pathay.
//  - form submit  -> { type: "psl-login", role, id }  => backend login
//  - report link  -> { type: "psl-report" }            => back to landing
//  - back button   -> { type: "psl-back" }              => back to landing
// Bridge script is injected into the login documents; source .html untouched.
// ---------------------------------------------------------------------------
const LOGIN_DOC_BRIDGE_SCRIPT = `<script>
document.addEventListener("submit",function(e){
  if (e.target && (e.target.id === "signup-form" || e.target.id === "login-form")) return;
  if (e.defaultPrevented) return;
  e.preventDefault();
  var role="";var b=document.querySelector('.roles button[aria-pressed="true"]');
  if(b)role=(b.getAttribute("data-role")||b.textContent).trim();
  var idEl=document.getElementById("id")||document.getElementById("uid");
  var pwEl=document.getElementById("pw")||document.getElementById("password");
  try{parent.postMessage({type:"psl-login",role:role,id:idEl?idEl.value:"",password:pwEl?pwEl.value:""},"*")}catch(_){}
});
document.addEventListener("click",function(e){
  var o=e.target.closest(".otp");
  if(o){e.preventDefault();
    var role="";var b=document.querySelector('.roles button[aria-pressed="true"]');
    if(b)role=b.textContent.trim();
    var idEl=document.getElementById("id")||document.getElementById("uid");
    var pwEl=document.getElementById("pw")||document.getElementById("password");
    try{parent.postMessage({type:"psl-login",role:role,id:idEl?idEl.value:"",password:pwEl?pwEl.value:""},"*")}catch(_){}
  }
});
document.addEventListener("click",function(e){
  var r=e.target.closest(".report, .sos a");
  if(r){e.preventDefault();try{parent.postMessage({type:"psl-report"},"*")}catch(_){}}
});
document.addEventListener("click",function(e){
  var b=e.target.closest("[data-psl-back]");
  if(b){e.preventDefault();try{parent.postMessage({type:"psl-back"},"*")}catch(_){}}
});

</script>`;

const DESKTOP_BACK_BUTTON = `<a data-psl-back href="#" style="display:inline-flex;align-items:center;gap:6px;color:#dbe7df;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);padding:6px 14px;border-radius:99px;font:600 12.5px Outfit,Inter,sans-serif;white-space:nowrap;text-decoration:none">← Home</a>`;
const MOBILE_BACK_BUTTON = `<button data-psl-back type="button" aria-label="Back to home" style="width:34px;height:34px;border-radius:50%;border:1px solid #f5d3bd;background:#fde4d5;color:#9a4510;font-size:17px;line-height:1;display:grid;place-items:center;cursor:pointer;flex:none">←</button>`;
const prepLoginDoc = (html) => {
  let out = html;

  // Desktop login doc: inject back button into the top nav (if not already present).
  if (out.includes('<div class="nav">') && !out.includes('data-psl-back')) {
    const before = out;
    out = out.split('<div class="nav">\n    <span class="brand">')
      .join('<div class="nav">\n    ' + DESKTOP_BACK_BUTTON + '\n    <span class="brand">');
    if (out === before) {
      out = out.replace(/<div class="nav">/, '<div class="nav">\n    ' + DESKTOP_BACK_BUTTON);
    }
  }

  // Mobile login doc already contains its back button in the header (embedded).
  // Only inject if missing.
  if (/<header\b/i.test(out) && !out.includes('data-psl-back')) {
    out = out.replace(
      /<header>(\s*)<div class="brand">/,
      '<header>$1<div style="display:flex;align-items:center;gap:10px">' + MOBILE_BACK_BUTTON + '<div class="brand">'
    );
    out = out.replace(
      /(<\/div>\s*<div class="lang")/,
      '</div>$1'
    );
  }

  // Last-resort fallback.
  if (!out.includes('data-psl-back')) {
    out = out.replace(/<div class="brand">/, '<div class="brand">' + MOBILE_BACK_BUTTON);
  }

  return injectBeforeBody(out, LOGIN_DOC_BRIDGE_SCRIPT);
};

const DESKTOP_LOGIN_DOC = prepLoginDoc(DESKTOP_LOGIN_HTML);
const MOBILE_LOGIN_DOC = prepLoginDoc(MOBILE_LOGIN_HTML);

const STYLES = `
html, body, #root { height: 100%; margin: 0; padding: 0; overflow: hidden; scroll-behavior: smooth !important; scrollbar-width: none !important; -ms-overflow-style: none !important; }
*::-webkit-scrollbar, html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; background: transparent !important; }
* { scrollbar-width: none !important; -ms-overflow-style: none !important; scroll-behavior: smooth; }
body { background: #f2efe9; }
#global-toast, #psl-toast-stack, .psl-toast, #gis-toast, .toast, .vet-toast, [data-gov-toast], [data-toast], [class*="toast"] { display: none !important; opacity: 0 !important; pointer-events: none !important; visibility: hidden !important; }
.psl-spa-root { position: fixed; inset: 0; }
.psl-spa-frame {
  position: absolute; inset: 0;
  width: 100%; height: 100%; border: 0; display: none;
}
.psl-spa-frame.is-active { display: block; }
.psl-frame-desktop { background: #f2faf9; }
.psl-frame-mobile { background: #faf6f0; }
.psl-login-layer { position: absolute; inset: 0; z-index: 10; background: #fff; }
.psl-login-layer iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: none; }
.psl-login-layer iframe.is-active { display: block; }
.psl-toast { display: none !important; opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; }
.psl-modal-backdrop { position: absolute; inset: 0; z-index: 10; background: rgba(11,40,30,.55); display: flex; align-items: center; justify-content: center; padding: 16px; }
.psl-modal-card { position: relative; width: min(750px,100%); max-height: calc(100dvh - 32px); overflow-y: auto; background: #fff; border: 1px solid #d7e3dd; border-radius: 6px; box-shadow: 0 24px 60px rgba(0,0,0,.35); display: flex; align-items: stretch; font-family: Outfit,Inter,system-ui,sans-serif; color: #16211d; }
.psl-modal-side { position: relative; flex: 0 0 270px; background-color: #0b352a; color: #fff; padding: 22px 20px; display: flex; flex-direction: column; justify-content: flex-start; text-shadow: 0 1px 8px rgba(0,0,0,.45); overflow: hidden; }
.psl-side-bg { position: absolute; inset: 0; background-size: cover; background-position: center; opacity: 0; transition: opacity .8s ease; }
.psl-side-bg.on { opacity: 1; }
.psl-side-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(11,53,42,.88), rgba(11,53,42,.55) 55%, rgba(8,35,27,.94)); }
.psl-side-content { position: relative; display: flex; flex-direction: column; justify-content: flex-start; height: 100%; }
.psl-modal-side .eyebrow { display: inline-block; align-self: flex-start; font-size: 10px; font-weight: 700; letter-spacing: .04em; white-space: nowrap; color: #ffe9c4; background: rgba(184,121,26,.30); border: 1px solid rgba(255,220,150,.45); padding: 4px 10px; border-radius: 99px; }
.psl-modal-side h2 { font-size: 29px; line-height: 1.15; margin: 12px 0 6px; font-weight: 700; }
.psl-modal-rule { width: 52px; height: 3px; border-radius: 2px; background: linear-gradient(90deg,#b8791a,#f0d48a); margin: 2px 0 8px; }
.psl-modal-side p { font-size: 12.5px; line-height: 1.55; color: #e6f3ec; margin: 0; }
.psl-modal-side .live { margin-top: auto; display: flex; align-items: center; gap: 8px; font-size: 12px; font-weight: 600; color: #fff; }
.psl-modal-side .dot { width: 9px; height: 9px; border-radius: 50%; background: #4cd26f; box-shadow: 0 0 0 3px rgba(76,210,111,.25); flex: none; }
.psl-modal-main { flex: 1; min-width: 0; padding: 22px 24px 18px; }
@media (max-width: 640px) {
  .psl-modal-side { display: none; }
  .psl-modal-card { width: min(400px,100%); }
}
.psl-modal-close { position: absolute; top: 8px; right: 10px; border: 0; background: none; font-size: 22px; line-height: 1; color: #6b756f; cursor: pointer; padding: 4px; }
.psl-modal-eyebrow { font-size: 11px; font-weight: 700; letter-spacing: .06em; white-space: nowrap; color: #0f4a3c; }
.psl-modal-title { font-size: 22px; margin: 6px 0 2px; color: #0f4a3c; }
.psl-modal-title span { color: #3e4f49; font-weight: 500; font-size: 16px; }
.psl-modal-sub { font-size: 12px; color: #64786f; margin: 0 0 4px; }
.psl-mode-tabs { display: flex; background: #e6f3ec; border-radius: 8px; padding: 4px; gap: 4px; margin: 12px 0 10px; }
.psl-mode-tab { flex: 1; border: 0; background: transparent; padding: 9px 8px; border-radius: 6px; font-size: 13px; font-weight: 600; color: #2d453b; cursor: pointer; font-family: inherit; transition: all .15s ease; text-align: center; }
.psl-mode-tab.active { background: #0f4a3c; color: #fff; box-shadow: 0 2px 6px rgba(15,74,60,.25); }
.psl-modal-roles { display: grid; grid-template-columns: repeat(4,1fr); background: #e6f3ec; border-radius: 6px; padding: 3px; gap: 3px; margin: 12px 0 2px; }
.psl-modal-roles button { border: 0; background: transparent; padding: 8px 4px; border-radius: 4px; font-size: 12px; color: #3e4f49; cursor: pointer; font-family: inherit; }
.psl-modal-roles button[aria-pressed="true"] { background: #0f4a3c; color: #fff; font-weight: 600; }
.psl-modal-label { display: block; font-size: 12.5px; font-weight: 600; margin: 10px 0 6px; }
.psl-modal-input { width: 100%; height: 42px; border: 2px solid #cfe6dc; border-radius: 6px; padding: 0 12px; font-size: 14px; color: #16211d; background: #fff; box-sizing: border-box; }
.psl-modal-input:focus { outline: none; border-color: #0f4a3c; box-shadow: 0 0 0 4px rgba(15,74,60,.15); }
.psl-modal-pwrow { position: relative; }
.psl-modal-pwrow .psl-modal-input { padding-right: 40px; }
.psl-modal-eye { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: 0; background: none; cursor: pointer; font-size: 15px; padding: 4px; }
.psl-modal-row { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
.psl-modal-hint { font-size: 11px; color: #64786f; }
.psl-modal-forgot { color: #b8791a; font-size: 12px; font-weight: 600; text-decoration: none; }
.psl-modal-cta { width: 100%; height: 44px; margin-top: 14px; background: #0f4a3c; color: #fff; border: 0; border-radius: 6px; font-size: 14px; font-weight: 700; letter-spacing: .05em; cursor: pointer; }
.psl-modal-cta:hover { background: #0b352a; }
.psl-modal-alt { text-align: center; font-size: 12.5px; color: #3e4f49; margin-top: 4px; }
.psl-modal-alt button { border: 0; background: none; color: #0f4a3c; font-weight: 700; cursor: pointer; font-size: 12.5px; }
.psl-modal-help { text-align: center; font-size: 11.5px; color: #64786f; margin: 10px 0 0; }
.psl-modal-help b { color: #b8791a; }
.psl-modal-success { margin-top:10px; background:#e6f3ec; border:1px solid #0f4a3c; color:#0f4a3c; font-size:12.5px; border-radius:6px; padding:10px 12px; text-align:center; }
.psl-modal-error { margin-top:10px; background:#fdf2f2; border:1px solid #f8b4b4; color:#9b1c1c; font-size:12.5px; border-radius:6px; padding:10px 12px; text-align:center; }
.psl-modal-info { margin-top:10px; background:#ebf5ff; border:1px solid #a4cafe; color:#1e429f; font-size:12.5px; border-radius:6px; padding:10px 12px; text-align:center; }
.psl-otp-box { background:#f2faf6; border:1px solid #9ed3bf; border-radius:8px; padding:14px; margin:12px 0 14px; text-align:left; }
.psl-otp-header { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
.psl-otp-badge { background:#0f4a3c; color:#fff; font-size:10px; font-weight:700; letter-spacing:.05em; padding:2px 8px; border-radius:4px; text-transform:uppercase; }
.psl-otp-to { font-size:12.5px; color:#1b382f; line-height:1.4; word-break:break-all; }
.psl-otp-code { font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace; font-size:17px; font-weight:800; letter-spacing:0.22em; color:#0f4a3c; }
.psl-otp-input { text-align:center; font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace; font-size:20px !important; font-weight:700; letter-spacing:0.35em !important; }
.psl-modal-backlink { background:none; border:0; color:#0f4a3c; font-weight:700; cursor:pointer; font-size:12.5px; }
`;

const ROLE_LABEL_BY_BACKEND = {
  CITIZEN: "Citizen",
  FARMER: "Citizen",
  USER: "Citizen",
  NGO: "Rescue Org",
  RESCUE: "Rescue Org",
  VETERINARY: "BVSc Vet",
  VETERNARIAN: "BVSc Vet",
  VET: "BVSc Vet",
  GOVERNMENT: "Gov",
  GOV: "Gov",
  AUTHORITY: "Gov",
  ADMIN: "Gov",
};

function LoginModal({ onClose, defaultRole = "Citizen" }) {
  const initialHash = typeof window !== "undefined" ? ((window.location.hash || "").split("?")[0] || "").toLowerCase() : "";
  const isInitialOtp = initialHash === "#signup-otp";
  const isInitialSignup = initialHash === "#signup" || initialHash === "#register" || isInitialOtp;

  const resolvedRole = initialHash.includes("vet") ? "BVSc Vet" : defaultRole;
  const [role, setRole] = useState(resolvedRole);
  const [showPw, setShowPw] = useState(false);
  const [mode, setMode] = useState(isInitialSignup ? "signup" : "signin");
  const [otpStep, setOtpStep] = useState(isInitialOtp);
  const [enteredOtp, setEnteredOtp] = useState("");
  const [otpCountdown, setOtpCountdown] = useState(300);
  const formatCountdown = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };
  const [signedUp, setSignedUp] = useState(false);
  const [otpSessionToken, setOtpSessionToken] = useState("");
  const [loginId, setLoginId] = useState("");
  const [loginPw, setLoginPw] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [authMsg, setAuthMsg] = useState("");
  const [authMsgType, setAuthMsgType] = useState("info"); // "info" | "success" | "error"
  const [roleMismatch, setRoleMismatch] = useState(null);
  const [loading, setLoading] = useState(false);
  const cardRef = useRef(null);
  const prevFocusRef = useRef(null);
  const roles = ["Citizen", "Rescue Org", "BVSc Vet", "Gov"];
  const API_BASE = PSL_API_BASE;
  // Remember whatever had focus so it can be restored on close.
  useEffect(() => {
    prevFocusRef.current = typeof document !== "undefined" ? document.activeElement : null;
    return () => {
      const prev = prevFocusRef.current;
      if (prev && typeof prev.focus === "function") {
        try { prev.focus(); } catch (_) { /* trigger may have unmounted */ }
      }
    };
  }, []);

  // Focus the first usable field on open and whenever the visible step changes
  // (sign in / sign up / OTP). This does not interfere with the OTP autoFocus.
  useEffect(() => {
    const t = setTimeout(() => {
      const card = cardRef.current;
      if (!card) return;
      const field = card.querySelector('input:not([type="hidden"]):not([disabled])');
      if (field) field.focus();
      else card.focus();
    }, 0);
    return () => clearTimeout(t);
  }, [mode, otpStep]);

  // Escape closes the dialog; all other keys (including OTP digits) pass through.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Countdown timer for OTP resend
  useEffect(() => {
    let t = null;
    if (otpStep && otpCountdown > 0) {
      t = setInterval(() => {
        setOtpCountdown((c) => (c > 0 ? c - 1 : 0));
      }, 1000);
    }
    return () => { if (t) clearInterval(t); };
  }, [otpStep, otpCountdown]);

  const roleToBackend = (r) => ({ Citizen: "Citizen", "Rescue Org": "Rescue Org", "BVSc Vet": "BVSc Vet", Gov: "Authority" }[r] || r);
  const KEY_BY_LABEL = { Citizen: "CITIZEN", "Rescue Org": "NGO", "BVSc Vet": "VET", Gov: "GOV" };

  const applyRoute = (user) => {
    const targetUser = user || {
      username: email ? email.trim().toLowerCase() : loginId,
      role: roleToBackend(role),
    };
    const { hash } = routeForUser({
      username: targetUser?.username ?? loginId,
      role: targetUser?.role,
      fallbackKey: KEY_BY_LABEL[role],
    });
    window.location.hash = hash;
    if (typeof onClose === "function") {
      onClose(false);
    }
    try {
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } catch {
      window.dispatchEvent(new Event("hashchange"));
    }
  };

  const handleIdChange = (value) => {
    setLoginId(value);
    setAuthMsg("");
  };

  const switchMode = (m) => {
    setMode(m);
    setAuthMsg("");
    setSignedUp(false);
    setOtpStep(false);
    setEnteredOtp("");
    setOtpSessionToken("");
    setLoginId("");
    setLoginPw("");
    if (m === "signup") {
      setFullName("");
      setEmail("");
    }
  };

  // Step 1 of Signup: Validate and Send Email OTP via Backend Node.js
  const handleInitiateSignup = async () => {
    setAuthMsg("");
    if (!fullName.trim()) {
      setAuthMsg("Please enter your full name");
      setAuthMsgType("error");
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      setAuthMsg("Please enter a valid Email / Gmail address");
      setAuthMsgType("error");
      return;
    }
    if (!loginPw || loginPw.length < 4) {
      setAuthMsg("Please enter a password with at least 4 characters");
      setAuthMsgType("error");
      return;
    }

    setLoading(true);
    setAuthMsg("Sending 6-digit verification OTP to your email...");
    setAuthMsgType("info");

    try {
      const data = await requestEmailOtp(cleanEmail, roleToBackend(role));
      setOtpCountdown(data.expiresInSeconds || 300);
      setOtpSessionToken(data.otpSessionToken || "");
      setEnteredOtp("");
      setOtpStep(true);
      setAuthMsg("");
    } catch (err) {
      setAuthMsg(err.message || "Failed to dispatch verification email");
      setAuthMsgType("error");
    } finally {
      setLoading(false);
    }
  };

  // Regeneration / Resend of Email OTP (invalidates previous and grants fresh 5-min window)
  const handleResendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return;
    setLoading(true);
    setAuthMsg("Regenerating a fresh 5-minute OTP...");
    setAuthMsgType("info");

    try {
      const data = await resendEmailOtp(cleanEmail, roleToBackend(role));
      setOtpCountdown(data.expiresInSeconds || 300);
      setOtpSessionToken(data.otpSessionToken || "");
      setEnteredOtp("");
      setAuthMsg("✓ A fresh verification code has been sent to your email.");
      setAuthMsgType("success");
    } catch (err) {
      setAuthMsg(err.message || "Failed to regenerate OTP");
      setAuthMsgType("error");
    } finally {
      setLoading(false);
    }
  };

  // Step 2 of Signup: Verify OTP against Backend and Register Account
  const handleVerifyOtpAndRegister = async () => {
    const clean = enteredOtp.trim();
    if (!clean || clean.length !== 6) {
      setAuthMsg("Please enter the complete 6-digit OTP code received in your email inbox");
      setAuthMsgType("error");
      return;
    }

    if (otpCountdown <= 0) {
      setAuthMsg("⚠️ OTP code has expired! Validity was strictly 5 minutes. Please click 'Regenerate OTP' below.");
      setAuthMsgType("error");
      return;
    }

    setLoading(true);
    setAuthMsg("Verifying OTP code...");
    setAuthMsgType("info");

    const cleanEmail = email.trim().toLowerCase();
    const finalUsername = cleanEmail;

    try {
      const { user, token } = await registerUserWithOtp({
        fullName: fullName.trim(),
        email: cleanEmail,
        password: loginPw,
        role: roleToBackend(role),
        otpCode: clean,
        otpSessionToken,
      });

      if (!token || !user) {
        setAuthMsg("Registration succeeded but the local session could not be started. Please sign in.");
        setAuthMsgType("error");
        setLoading(false);
        return;
      }
      setSession({ token, user });
      setAuthMsg(`✓ Account created for ${fullName.trim()}! Redirecting...`);
      setAuthMsgType("success");
      setTimeout(() => {
        applyRoute(user);
      }, 700);
    } catch (e) {
      setAuthMsg(e?.message || "Failed to complete registration. Please check your network connection.");
      setAuthMsgType("error");
    } finally {
      setLoading(false);
    }
  };

  // Sign In handler for existing users. roleOverride lets wrong-role
  // recovery retry immediately with the account's actual portal role.
  const handleSignIn = async (roleOverride = "") => {
    const selectedRole = typeof roleOverride === "string" && roleOverride ? roleOverride : role;
    if (selectedRole !== role) setRole(selectedRole);
    setLoading(true);
    setAuthMsg("");
    setRoleMismatch(null);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: loginId, password: loginPw, role: roleToBackend(selectedRole) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthMsg(data.error || "Authentication failed");
        setAuthMsgType("error");
        if (data.code === "ROLE_MISMATCH" && data.actualRole) {
          setRoleMismatch({ actualRole: data.actualRole, requestedRole: data.requestedRole || "" });
        }
        return;
      }
      if (!data.token || !data.user) {
        setAuthMsg("Sign-in response was incomplete. Please try again.");
        setAuthMsgType("error");
        return;
      }
      setSession({ token: data.token, user: data.user });
      setAuthMsg("Signed in. Redirecting...");
      setAuthMsgType("success");
      setTimeout(() => {
        applyRoute({ username: data.user.username, role: data.user.role });
      }, 500);
    } catch (e) {
      setAuthMsg("Backend not reachable. Sign in requires the local service; please retry.");
      setAuthMsgType("error");
    } finally {
      // Release the submit button on wrong password, wrong role, incomplete
      // response, network error, early return and success alike.
      setLoading(false);
    }
  };

  const [photoIdx, setPhotoIdx] = useState(resolvedRole === "BVSc Vet" ? 1 : 0);
  useEffect(() => {
    if (role === "BVSc Vet") {
      setPhotoIdx(1);
      return;
    }
    const t = setInterval(() => setPhotoIdx((v) => (v + 1) % SIDE_IMGS.length), 3000);
    return () => clearInterval(t);
  }, [role]);

  useEffect(() => {
    if (defaultRole && defaultRole !== role) {
      setRole(defaultRole);
      if (defaultRole === "BVSc Vet") setPhotoIdx(1);
    }
  }, [defaultRole]);

  const mismatchRole = roleMismatch?.actualRole
    ? (ROLE_LABEL_BY_BACKEND[String(roleMismatch.actualRole).trim().toUpperCase()] || "Citizen")
    : "";

  return (
    <div className="psl-modal-backdrop" onClick={onClose}>
      <div
        className="psl-modal-card"
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="psl-modal-heading"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="psl-modal-close" onClick={onClose} aria-label="Close">×</button>
        <div className="psl-modal-side">
          {SIDE_IMGS.map((src, i) => (
            <div key={i} className={"psl-side-bg" + (i === photoIdx ? " on" : "")} style={{ backgroundImage: "url(" + src + ")" }} />
          ))}
          <div className="psl-side-shade"></div>
          <div className="psl-side-content">
            <div className="eyebrow" style={{ whiteSpace: "nowrap" }}>भारत सरकार | Government of India</div>
            <h2>{mode === "signin" ? (role === "BVSc Vet" ? "BVSc Veterinary Access" : "Welcome Back") : (otpStep ? "Verify Email" : "Create Account")}</h2>
            <div className="psl-modal-rule"></div>
            <p>
              {mode === "signin"
                ? "Street veterinary care, rescue dispatch & shelter care — live across India."
                : (otpStep
                  ? "Security verification via 6-digit one-time passcode sent to your registered Gmail / Email."
                  : "Register as an accredited responder, clinician, officer or citizen on India's animal welfare network.")}
            </p>
            <div className="live"><span className="dot"></span>24×7 Rapid Dispatch • 1962</div>
          </div>
        </div>

        <div className="psl-modal-main">
          <div className="psl-modal-eyebrow" style={{ whiteSpace: "nowrap" }}>भारत सरकार | Government of India</div>
          <h2 className="psl-modal-title" id="psl-modal-heading">
            {mode === "signin" ? (
              <>PashuSahay <span>/ पशुसहाय</span></>
            ) : (
              otpStep ? (
                <>Email Verification <span>/ ইমেল যাচাই</span></>
              ) : (
                <>Create Account <span>/ নতুন একাউন্ট</span></>
              )
            )}
          </h2>
          <p className="psl-modal-sub">
            {otpStep
              ? `6-digit OTP code sent to ${email || "your email"}`
              : "Digital Animal Welfare & Emergency Response Platform"}
          </p>

          {/* Mode Switcher Tabs */}
          {!otpStep && (
            <div className="psl-mode-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signin"}
                className={"psl-mode-tab" + (mode === "signin" ? " active" : "")}
                onClick={() => switchMode("signin")}
              >
                Sign In / লগইন
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                className={"psl-mode-tab" + (mode === "signup" ? " active" : "")}
                onClick={() => switchMode("signup")}
              >
                Create Account / সাইন আপ
              </button>
            </div>
          )}

          {/* Role selector (available in signin and initial signup) */}
          {!otpStep && (
            <div className="psl-modal-roles" role="group" aria-label="Role">
              {roles.map((r) => (
                <button key={r} type="button" aria-pressed={r === role} onClick={() => { setRole(r); setRoleMismatch(null); setAuthMsg(""); }}>{r}</button>
              ))}
            </div>
          )}

          {/* ================= MODE: SIGNIN ================= */}
          {mode === "signin" && (
            <>
              <label className="psl-modal-label" htmlFor="psl-m-id">{role === "BVSc Vet" ? "BVSc Vet ID / Registration / Email" : "Username / Email"}</label>
              <input
                id="psl-m-id"
                className="psl-modal-input"
                type="text"
                placeholder="Username or email address"
                autoComplete="username"
                value={loginId}
                onChange={(e) => handleIdChange(e.target.value)}
              />

              <label className="psl-modal-label" htmlFor="psl-m-pw">Password</label>
              <div className="psl-modal-pwrow">
                <input
                  id="psl-m-pw"
                  className="psl-modal-input"
                  type={showPw ? "text" : "password"}
                  placeholder="Enter secure password"
                  autoComplete="current-password"
                  value={loginPw}
                  onChange={(e) => setLoginPw(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleSignIn(); }}
                />
                <button
                  type="button"
                  className="psl-modal-eye"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  onClick={() => setShowPw((v) => !v)}
                >
                  {showPw ? "🙈" : "👁"}
                </button>
              </div>

              <div className="psl-modal-row" style={{ justifyContent: "flex-end" }}>
                <a
                  className="psl-modal-forgot"
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    setAuthMsg("Password reset is handled by the PashuSahay helpdesk. Call 1962 / 1800-425-0012.");
                    setAuthMsgType("info");
                    window.pslToast?.("Password reset: call 1962 / 1800-425-0012", "warn");
                  }}
                >
                  Forgot password?
                </a>
              </div>

              <button
                className="psl-modal-cta"
                type="button"
                onClick={() => handleSignIn()}
                disabled={loading}
              >
                {loading ? "AUTHENTICATING..." : "SIGN IN TO TELEMETRY →"}
              </button>

              <div className="psl-modal-alt">
                <span>New to PashuSahay? <button type="button" onClick={() => switchMode("signup")}>Create an account ↗</button></span>
              </div>
            </>
          )}

          {/* ================= MODE: SIGNUP - STEP 1 (Details) ================= */}
          {mode === "signup" && !otpStep && (
            <>
              <label className="psl-modal-label" htmlFor="psl-m-name">Full Name</label>
              <input
                id="psl-m-name"
                className="psl-modal-input"
                type="text"
                placeholder="Full name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />

              <label className="psl-modal-label" htmlFor="psl-m-email">Email / Gmail</label>
              <input
                id="psl-m-email"
                className="psl-modal-input"
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <label className="psl-modal-label" htmlFor="psl-m-pw">Password</label>
              <div className="psl-modal-pwrow">
                <input
                  id="psl-m-pw"
                  className="psl-modal-input"
                  type={showPw ? "text" : "password"}
                  placeholder="Enter secure password"
                  autoComplete="new-password"
                  value={loginPw}
                  onChange={(e) => setLoginPw(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleInitiateSignup(); }}
                />
                <button
                  type="button"
                  className="psl-modal-eye"
                  aria-label={showPw ? "Hide password" : "Show password"}
                  onClick={() => setShowPw((v) => !v)}
                >
                  {showPw ? "🙈" : "👁"}
                </button>
              </div>

              <button
                className="psl-modal-cta"
                type="button"
                onClick={handleInitiateSignup}
                disabled={loading}
              >
                {loading ? "PREPARING..." : "SEND EMAIL OTP →"}
              </button>

              <div className="psl-modal-alt">
                <span>Already registered? <button type="button" className="psl-modal-backlink" onClick={() => switchMode("signin")}>Back to Sign In</button></span>
              </div>
            </>
          )}

          {/* ================= MODE: SIGNUP - STEP 2 (Email OTP Box) ================= */}
          {mode === "signup" && otpStep && (
            <>
              <div className="psl-otp-box">
                <div className="psl-otp-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="psl-otp-badge">Secure Email OTP</span>
                  <span style={{
                    fontSize: "12px",
                    fontWeight: "700",
                    fontFamily: "ui-monospace, monospace",
                    color: otpCountdown > 60 ? "#0f4a3c" : (otpCountdown > 0 ? "#b45309" : "#dc2626"),
                    background: otpCountdown > 0 ? "rgba(15,74,60,0.08)" : "rgba(220,38,38,0.1)",
                    padding: "3px 8px",
                    borderRadius: "6px"
                  }}>
                    ⏱ {otpCountdown > 0 ? `${formatCountdown(otpCountdown)} (5 min limit)` : "EXPIRED"}
                  </span>
                </div>
                <div className="psl-otp-to">
                  6-Digit OTP code dispatched to: <b>{email}</b>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                <label className="psl-modal-label" htmlFor="psl-m-otp" style={{ margin: 0 }}>Enter 6-Digit Email OTP</label>
                <button
                  type="button"
                  className="psl-modal-backlink"
                  onClick={async () => {
                    try {
                      if (!navigator.clipboard || !navigator.clipboard.readText) {
                        setAuthMsg("Please paste manually (Ctrl+V or tap & hold)");
                        setAuthMsgType("info");
                        return;
                      }
                      const text = await navigator.clipboard.readText();
                      const match = (text || "").replace(/[^0-9]/g, "").slice(0, 6);
                      if (match && match.length === 6) {
                        setEnteredOtp(match);
                        setAuthMsg(`✓ Pasted OTP ${match} from clipboard`);
                        setAuthMsgType("success");
                      } else {
                        setAuthMsg("No 6-digit OTP code found in clipboard");
                        setAuthMsgType("info");
                      }
                    } catch (err) {
                      setAuthMsg("Please paste manually into the input box");
                      setAuthMsgType("info");
                    }
                  }}
                  style={{ fontSize: "12px", color: "#0f4a3c", fontWeight: "700", display: "inline-flex", alignItems: "center", gap: "4px", background: "rgba(15,74,60,0.08)", padding: "2px 8px", borderRadius: "5px" }}
                >
                  📋 Paste Code
                </button>
              </div>
              <input
                id="psl-m-otp"
                className="psl-modal-input psl-otp-input"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                placeholder="• • • • • •"
                autoComplete="one-time-code"
                value={enteredOtp}
                onChange={(e) => setEnteredOtp(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                onKeyDown={(e) => { if (e.key === "Enter") handleVerifyOtpAndRegister(); }}
                autoFocus
              />

              <div className="psl-modal-row" style={{ marginTop: "12px", fontSize: "12px", color: "#64786f", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>
                  {otpCountdown > 0 ? (
                    <span style={{ color: otpCountdown <= 60 ? "#dc2626" : "#0f4a3c", fontWeight: "600" }}>
                      ⏱ Valid for {formatCountdown(otpCountdown)} mins
                    </span>
                  ) : (
                    <span style={{ color: "#dc2626", fontWeight: "700" }}>⚠️ Code Expired (5m limit)</span>
                  )}
                </span>
                <button
                  type="button"
                  className="psl-modal-backlink"
                  onClick={handleResendOtp}
                  disabled={loading}
                  style={{ color: "#0f4a3c", fontWeight: "700", textDecoration: "underline" }}
                >
                  🔄 Regenerate OTP
                </button>
              </div>

              <button
                className="psl-modal-cta"
                type="button"
                onClick={handleVerifyOtpAndRegister}
                disabled={loading || otpCountdown <= 0}
              >
                {loading ? "VERIFYING OTP..." : (otpCountdown <= 0 ? "OTP EXPIRED — CLICK REGENERATE ↺" : "VERIFY OTP & COMPLETE REGISTRATION →")}
              </button>

              <div className="psl-modal-alt" style={{ marginTop: "12px" }}>
                <button
                  type="button"
                  className="psl-modal-backlink"
                  onClick={() => { setOtpStep(false); setAuthMsg(""); }}
                >
                  ← Edit Details / Change Email
                </button>
              </div>
            </>
          )}

          {/* Feedback / Toast Message */}
          {authMsg ? (
            <div className={
              authMsgType === "success" || authMsg.startsWith("✓")
                ? "psl-modal-success"
                : (authMsgType === "error" || authMsg.startsWith("✕") || authMsg.startsWith("Please") || authMsg.startsWith("Invalid")
                  ? "psl-modal-error"
                  : "psl-modal-info")
            }>
              {authMsg}
            </div>
          ) : null}

          {mismatchRole ? (
            <button
              type="button"
              className="psl-modal-backlink"
              style={{ display: "block", margin: "8px auto 0", padding: "8px 12px" }}
              disabled={loading}
              onClick={() => handleSignIn(mismatchRole)}
            >
              Switch to {mismatchRole} login and continue
            </button>
          ) : null}

          <div className="psl-modal-help">Emergency? Call <b>1962 / 1800-425-0012</b> — no login needed.</div>
        </div>
      </div>
    </div>
  );
}

/** Hash used while the landing page shows its login layer. */
const LOGIN_HASH = "#login";

/** True when the address bar currently points at the login layer. */
function isLoginHash() {
  if (typeof window === "undefined") return false;
  const h = ((window.location.hash || "").split("?")[0] || "").toLowerCase();
  return h === "#login" || h === "#login-vet" || h === "#signup" || h === "#register" || h === "#signup-otp";
}

export default function Landing() {
  const [isMobile, setIsMobile] = useState(() => detectMobile());
  const desktopFrameRef = useRef(null);
  const mobileFrameRef = useRef(null);
  const loginFrameRef = useRef(null);
  const [loginOpen, setLoginOpen] = useState(() => isLoginHash());
  const [loginRole, setLoginRole] = useState(() => {
    const h = (typeof window !== "undefined" ? (window.location.hash || "").split("?")[0] || "" : "").toLowerCase();
    if (h.includes("vet")) return "BVSc Vet";
    if (h.includes("ngo")) return "Rescue Org";
    if (h.includes("gov") || h.includes("admin")) return "Gov";
    return "Citizen";
  });
  const [loaded, setLoaded] = useState({ landingDesktop: false, landingMobile: false, loginMobile: false });

  const openLogin = useCallback((targetRole = "Citizen") => {
    setLoginRole(targetRole);
    setLoginOpen(true);
    // Keep a ?view=desktop|mobile override attached when the app rewrites the
    // hash to open the login layer, otherwise post-login routing loses it.
    let query = "";
    try {
      const current = new URLSearchParams((window.location.hash || "").split("?")[1] || "");
      const view = current.get("view");
      if (view === "desktop" || view === "mobile") query = `?view=${view}`;
    } catch (e) { /* hash routing unavailable */ }
    const targetHash = `${targetRole === "BVSc Vet" ? "#login-vet" : LOGIN_HASH}${query}`;
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }, []);

  const closeLogin = useCallback((clearHash = true) => {
    setLoginOpen(false);
    if (clearHash && isLoginHash()) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    const keys = [isMobile ? "landingMobile" : "landingDesktop"];
    if (loginOpen && isMobile) keys.push("loginMobile");
    setLoaded((prev) => {
      if (keys.every((k) => prev[k])) return prev;
      const next = { ...prev };
      keys.forEach((k) => {
        next[k] = true;
      });
      return next;
    });
  }, [isMobile, loginOpen]);

  useEffect(() => {
    let timer = null;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIsMobile(detectMobile()), 10);
    };
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const h = ((window.location.hash || "").split("?")[0] || "").toLowerCase();
      if (h.includes("vet")) {
        setLoginRole("BVSc Vet");
      }
      setLoginOpen(isLoginHash());
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    // Only accept bridge messages from our own same-origin sandboxed frames.
    // Without this check any page can spoof a login and write auth state.
    const fromOwnFrame = (e) =>
      !!e &&
      e.origin === window.location.origin &&
      [desktopFrameRef.current, mobileFrameRef.current, loginFrameRef.current].some(
        (frame) => frame && frame.contentWindow === e.source
      );

    const onLoginMessage = (e) => {
      if (!fromOwnFrame(e)) return;
      const d = e.data;
      if (d === "psl-open-login") {
        openLogin("Citizen");
      } else if (d === "psl-open-login-vet") {
        openLogin("BVSc Vet");
      } else if (d && typeof d === "object" && (d.type === "psl-open-login" || d.type === "psl-login-open")) {
        openLogin(d.role || "Citizen");
      }
    };
    const onLoginDocMsg = async (e) => {
      if (!fromOwnFrame(e)) return;
      const d = e && e.data;
      if (!d || typeof d !== "object") return;
      if (d.type === "psl-login") {
        // Never route from a postMessage payload alone. The backend must
        // either issue the token here or verify a token an iframe already got.
        let user = null;
        let token = "";
        try {
          // The embedded login screen already obtained a backend token.
          // Verify it here instead of trusting the postMessage payload or
          // sending the password a second time.
          if (d.token) {
            const res = await fetch(`${PSL_API_BASE}/api/auth/me`, {
              headers: { Authorization: `Bearer ${d.token}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.user) throw new Error("Session verification failed");
            token = d.token;
            user = data.user;
          } else if (d.id && d.password) {
            const res = await fetch(`${PSL_API_BASE}/api/auth/login`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                username: d.id,
                password: d.password,
                role: roleToBackendForBridge(d.role),
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.token || !data.user) {
              throw new Error(data.error || "Authentication failed");
            }
            token = data.token;
            user = data.user;
          } else {
            throw new Error("Missing sign-in credentials");
          }
        } catch (err) {
          const message = err?.message || "Authentication failed. Please check your role and credentials.";
          console.warn("[psl-login] rejected:", message, "hasSource=" + !!e.source);
          // The embedded mobile form disables its button before it sends
          // psl-login. Never leave it disabled when parent verification fails.
          try {
            e.source?.postMessage({ type: "psl-login-failed", message }, "*");
          } catch (postErr) { console.warn("[psl-login] reply failed:", postErr?.message || postErr); }
          return;
        }

        let safeUser = user;
        if (typeof safeUser === "string") {
          try { safeUser = JSON.parse(safeUser); } catch (e) { safeUser = null; }
        }
        if (!safeUser) {
          try {
            e.source?.postMessage({
              type: "psl-login-failed",
              message: "Session verification failed. Please try again.",
            }, "*");
          } catch (_) { /* source may have closed */ }
          return;
        }
        setSession({ token, user: safeUser });
        const { hash } = routeForUser({
          username: safeUser.username || "",
          role: safeUser.role,
        });
        closeLogin(false);
        window.location.hash = hash;
      } else if (d.type === "psl-report") {
        closeLogin();
      } else if (d.type === "psl-back") {
        closeLogin();
      } else if (d.type === "psl-language-change" && d.lang) {
        try {
          localStorage.setItem("psl_lang", d.lang);
          window.dispatchEvent(new CustomEvent("psl-language-change", { detail: { lang: d.lang } }));
          window.dispatchEvent(new Event("languagechange"));
          const frames = document.querySelectorAll("iframe");
          frames.forEach((f) => {
            try {
              if (f.contentWindow && f.contentWindow !== e.source) {
                f.contentWindow.postMessage({ type: "psl-language-change", lang: d.lang }, "*");
              }
            } catch {}
          });
        } catch {}
      }
    };
    window.addEventListener("message", onLoginMessage);
    window.addEventListener("message", onLoginDocMsg);
    return () => {
      window.removeEventListener("message", onLoginMessage);
      window.removeEventListener("message", onLoginDocMsg);
    };
  }, [openLogin, closeLogin]);

  return (
    <>
      <style>{STYLES}</style>
      <div className="psl-spa-root">
        <iframe
          className={"psl-spa-frame psl-frame-desktop" + (!isMobile ? " is-active" : "")}
          title="PashuSahay Desktop"
          ref={desktopFrameRef}
          allow="geolocation; camera; microphone; fullscreen; clipboard-write"
          srcDoc={loaded.landingDesktop ? DESKTOP_DOC : ""}
        />
        <iframe
          className={"psl-spa-frame psl-frame-mobile" + (isMobile ? " is-active" : "")}
          title="PashuSahay Mobile"
          ref={mobileFrameRef}
          allow="geolocation; camera; microphone; fullscreen; clipboard-write"
          srcDoc={loaded.landingMobile ? MOBILE_DOC : ""}
        />
        {loginOpen ? (
          isMobile ? (
            <div className="psl-login-layer">
              <iframe
                className="is-active"
                title="PashuSahay Login Mobile"
                ref={loginFrameRef}
                allow="fullscreen; clipboard-write"
                srcDoc={loaded.loginMobile ? MOBILE_LOGIN_DOC : ""}
              />
            </div>
          ) : (
            <LoginModal key={loginRole} onClose={closeLogin} defaultRole={loginRole} />
          )
        ) : null}
      </div>
    </>
  );
}
