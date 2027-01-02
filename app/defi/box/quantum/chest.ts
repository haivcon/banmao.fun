// Shared vector fragments for the preview and Solidity renderer.
const head = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 640 800">
<defs>
<radialGradient id="night"><stop stop-color="#21435c"/><stop offset=".65" stop-color="#101c32"/><stop offset="1" stop-color="#070a14"/></radialGradient>
<linearGradient id="gold" x2=".25" y2="1"><stop stop-color="#fff5bb"/><stop offset=".22" stop-color="#eba842"/><stop offset=".43" stop-color="#8b471c"/><stop offset=".63" stop-color="#ffdc83"/><stop offset="1" stop-color="#b96928"/></linearGradient>
<linearGradient id="ice" x2=".25" y2="1"><stop stop-color="#edffff"/><stop offset=".24" stop-color="#39f8ff"/><stop offset=".51" stop-color="#08719e"/><stop offset=".74" stop-color="#70ffff"/><stop offset="1" stop-color="#04628a"/></linearGradient>
<linearGradient id="steel" x2="0" y2="1"><stop stop-color="#192843"/><stop offset=".25" stop-color="#48627a"/><stop offset=".49" stop-color="#1d324a"/><stop offset="1" stop-color="#090f22"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#76faff" stop-opacity=".6"/><stop offset="1" stop-color="#02ceff" stop-opacity="0"/></radialGradient>
<path id="star" d="M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z"/>
<radialGradient id="peel" cx=".32" cy=".38" r=".68"><stop stop-color="#fffaa4"/><stop offset=".46" stop-color="#ffe535"/><stop offset=".79" stop-color="#f8b514"/><stop offset="1" stop-color="#b96107"/></radialGradient>
<linearGradient id="stem" x2=".1" y2="1"><stop stop-color="#935311"/><stop offset=".34" stop-color="#9dab15"/><stop offset="1" stop-color="#ffe738"/></linearGradient>
<radialGradient id="fur" cx=".43" cy=".45" r=".58"><stop stop-color="#fff5ca"/><stop offset=".64" stop-color="#ffb861"/><stop offset=".86" stop-color="#e4802c"/><stop offset="1" stop-color="#994016"/></radialGradient>
<radialGradient id="cream" cx=".45" cy=".35" r=".75"><stop stop-color="white"/><stop offset=".68" stop-color="#ffedcc"/><stop offset="1" stop-color="#db9650"/></radialGradient>
<linearGradient id="amber" x2="0" y2="1"><stop stop-color="#451810"/><stop offset=".85" stop-color="#ffac24"/><stop offset="1" stop-color="#fff397"/></linearGradient>
<g id="eye"><animateTransform attributeName="transform" type="scale" values="1 1;1 1;1 .07;1 1;1 1" keyTimes="0;.62;.64;.66;1" dur="5.8s" repeatCount="indefinite"/>
<path d="M-19 7C-21-21 16-27 18 5Q18 14 12 14Q0 10-16 15Z" fill="url(#amber)" stroke="#592617" stroke-width="3"/>
<g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;3 1;3 1;0 0;0 0;-2 2;0 0" dur="11s" repeatCount="indefinite" /><ellipse cy="1" rx="12" ry="13" fill="#201422"/><circle cx="-5" cy="-6" r="5.6" fill="white"><animate attributeName="opacity" values="1;.65;1" dur="3s" repeatCount="indefinite"/></circle><circle cx="6" cy="4" r="2" fill="#ffedbc"/></g>
</g>
<g id="paw">
<ellipse cy="12" rx="26" ry="15" fill="#0b0a15" opacity=".65"/>
<path d="M-24 0C-25-30 22-32 24-2C31 28-27 31-24 0" fill="url(#fur)" stroke="#b35a21" stroke-width="2"/>
<path d="M-21 7Q-16-3-8 3Q0-5 8 3Q16 0 21 8C20 25-20 25-21 7" fill="url(#cream)"/>
<path d="M-8 9L-7 18M7 9L8 18" stroke="#d98845" stroke-width="2"/>
</g>
<g id="guardian"><animateTransform attributeName="transform" type="rotate" values="-2 0 68;2 0 68;-2 0 68" dur="7s" repeatCount="indefinite"/>
<path d="M-91 86Q-116-53-44-104Q-28-113-42-148L-9-156Q-8-124 8-114Q110-66 91 86Z" fill="url(#peel)" stroke="#ffd763" stroke-width="3"/>
<g><animateTransform attributeName="transform" type="rotate" values="-4 -17 -111;4 -17 -111;-4 -17 -111" dur="4.2s" repeatCount="indefinite" /><path d="M-43-104Q-29-114-43-151L-9-156Q-9-124 8-114Q-13-120-43-104" fill="url(#stem)"/>
<ellipse cx="-27" cy="-154" rx="18" ry="8" transform="rotate(-14 -27 -154)" fill="#895033" stroke="#efb16e" stroke-width="2"/></g>
<path d="M-92-18Q-76-76-38-92" stroke="#ffffba" stroke-width="6" opacity=".68" stroke-linecap="round" fill="none"/>
<path d="M73-45L81-29" stroke="#cd7d09" stroke-width="3" stroke-linecap="round"/>
<ellipse cy="2" rx="88" ry="76" fill="#ffed71"/>
<ellipse rx="87" ry="75" fill="url(#fur)" stroke="#bf711a" stroke-width="2"/>
<path d="M-34-66Q-31-48-15-36L-20-72M-10-73Q-5-41 0-33Q6-39 11-73M20-72L16-36Q30-46 34-66M-86-6L-63 3L-86 6M86-6L63 3L86 6M-83 14L-63 15L-78 28M83 14L63 15L78 28" fill="#bc521b" opacity=".61"/>
<path d="M-60 14Q-60-33-23-46L-12 10H12L23-46Q60-33 60 14Q81 38 40 62Q0 86-40 62Q-81 40-60 14" fill="url(#cream)" opacity=".76"/>
<ellipse cx="-50" cy="16" rx="15" ry="7" fill="#fa8064"/><ellipse cx="50" cy="16" rx="15" ry="7" fill="#fa8064"/>
<g fill="none" stroke="#fff2bd" opacity=".5" stroke-linecap="round" stroke-width="2">
<path id="tufts" d="M-52-53L-44-42M-45-56L-41-49M-27-60L-23-51M-18-54L-13-42M-6-57L-4-43M-71-18L-63-12M-75-10L-66-6"/>
<use href="#tufts" transform="scale(-1 1)"/></g>`;

const sleep = `<path d="M-55 0Q-37 18-20 0M20 0Q37 18 55 0" stroke="#542019" stroke-width="5" stroke-linecap="round" fill="none"/><animateTransform attributeName="transform" type="translate" values="0 1;0 10;0 1" dur="4.3s" repeatCount="indefinite"/>`;

const awake = `<use href="#eye" x="-37" y="-7"/><use href="#eye" x="37" y="-7"/>`;

const wink = `<path d="M-55 0Q-37 15-20 0" stroke="#542019" stroke-width="5" stroke-linecap="round" fill="none"/><use href="#eye" x="37" y="-7"/>`;

const sky = `<ellipse cx="-23" cy="26" rx="30" ry="19" fill="url(#cream)"/><ellipse cx="23" cy="26" rx="30" ry="19" fill="url(#cream)"/>
<path d="M-38 33Q-20 49 0 32Q20 49 41 28M0 32V21" stroke="#792e26" stroke-width="3.5" fill="none" stroke-linecap="round"/>
<path d="M-11 15Q0 10 11 15Q11 20 0 26Q-10 20-11 15" fill="#ee7768" stroke="#b55744"/>
<path d="M-5 16H1" stroke="#ffd0b1" stroke-width="2"/>
<g><animateTransform attributeName="transform" type="scale" values="1 1;1.04 .92;1 1" dur="3.7s" repeatCount="indefinite" /><path d="M-39 21Q-75 10-118 15M-40 26Q-80 26-112 41M39 21Q75 10 118 15M40 26Q80 26 112 41" stroke="#fff6ca" fill="none" stroke-width="1.6"/></g>
</g>
<radialGradient id="halo"><stop stop-color="#ffa727" stop-opacity=".65"/><stop offset="1" stop-color="#f58421" stop-opacity="0"/></radialGradient>
<g id="crown" stroke="#ffc558" fill="url(#gold)" stroke-width="2"><path d="M-41-26L-20-12L0-35L20-12L41-26L33 3H-33Z"/><path d="M-32-3H32" stroke="#803923"/><path d="M0-24L8-14L0-5L-8-14Z" fill="#00d9fa"/></g>
<g id="gem"><path d="M0-40L18-10L12 22L-9 29L-18-9Z" fill="url(#ice)"/><path d="M0-40L6-8L-9 29L-18-9Z" fill="#b6ffff" opacity=".6"/><path d="M-9 29L6-8L18-10L12 22Z" fill="#006a9b"/></g>
<g id="coin"><circle r="15" fill="url(#gold)" stroke="#ffce71" stroke-width="2"/><circle r="11" fill="#99501a"/><path d="M-9-9L-4-5Q0-6 4-5L9-9V2C9 11-9 11-9 2Z" fill="#ffe994"/><path d="M-5 0H-2M2 0H5M-1 3H1" stroke="#451d10" stroke-width="2"/></g>
<g id="sparks" fill="#ffecb9"><animate attributeName="opacity" values="1;.34;1" dur="3.6s" repeatCount="indefinite"/><use href="#star" x="95" y="159"/><use href="#star" x="524" y="189"/><use href="#star" x="376" y="86"/><circle cx="133" cy="113" r="2"/><circle cx="455" cy="146" r="2"/><circle cx="521" cy="310" r="3"/><circle cx="116" cy="247" r="3"/><circle cx="261" cy="89" r="1.5"/></g>
</defs><rect width="640" height="800" rx="38" fill="#070b17"/><g color="`;

const cave = `<ellipse cx="320" cy="303" rx="303" ry="274" fill="url(#night)"/>
<defs><g id="quartz"><ellipse rx="88" ry="152" fill="url(#glow)"><animate attributeName="opacity" values=".4;1;.4" dur="6s" repeatCount="indefinite"/></ellipse>
<use href="#gem" transform="translate(-30 28) rotate(-34) scale(1.3)"/><use href="#gem" transform="rotate(-9) scale(2.3 3.1)"/><use href="#gem" transform="translate(27 14) rotate(19) scale(1.1 2)"/><use href="#star" fill="white" x="-20" y="-117"/></g></defs>
<use href="#quartz" transform="translate(92 397)"/><use href="#quartz" transform="translate(552 301) scale(-.83 .94)"/>
<g><animateTransform attributeName="transform" type="translate" values="0 -9;0 7;0 -9" dur="5s" repeatCount="indefinite"/><use href="#gem" transform="translate(136 183) rotate(-18) scale(.64)"/><use href="#gem" transform="translate(472 147) rotate(30) scale(.48)"/></g>`;

const gift = `<rect x="19" y="19" width="602" height="550" rx="30" fill="#38122a"/><circle cx="320" cy="307" r="275" fill="url(#halo)"/>
<defs><linearGradient id="silk" x2=".2" y2="1"><stop stop-color="#65092d"/><stop offset=".24" stop-color="#ffb59e"/><stop offset=".48" stop-color="#a81942"/><stop offset=".8" stop-color="#ff5c76"/><stop offset="1" stop-color="#760d30"/></linearGradient></defs>
<g id="ribbon" stroke="#ffc292" stroke-width="1.5"><animateTransform attributeName="transform" type="rotate" values="-4 100 240;4 100 240;-4 100 240" dur="5s" repeatCount="indefinite"/>
<path d="M67 130Q22 172 127 210Q155 224 91 265L103 291Q214 218 139 191Q42 161 67 130" fill="#951835"/>
<path d="M42 317C41 256 170 248 147 196C219 264 26 283 70 362L40 344L27 362Z" fill="url(#silk)"/></g>
<use href="#ribbon" transform="translate(640 -36) scale(-1 1)"/>
<path d="M124 146C65 105 112 97 124 117C151 90 170 124 124 146M494 209Q454 179 494 184Q534 177 494 209" fill="#ffa2af"><animateTransform attributeName="transform" type="translate" values="0 10;0 -16;0 10" dur="6s" repeatCount="indefinite"/></path>`;

const shared = `<ellipse cx="167" cy="268" rx="155" ry="274" fill="url(#halo)"/><ellipse cx="474" cy="268" rx="155" ry="274" fill="url(#glow)"/>
<g fill="none" stroke-width="3"><path id="west" d="M320 218C-58-187-58 623 320 218" stroke="url(#gold)"/><path id="east" d="M320 218C698-187 698 623 320 218" stroke="url(#ice)"/>
<g stroke="white" stroke-dasharray="28 795" opacity=".8"><animate attributeName="stroke-dashoffset" from="0" to="-823" dur="7s" repeatCount="indefinite"/><use href="#west"/><use href="#east"/></g></g>
<circle r="9" fill="#fff292"><animateMotion dur="7s" repeatCount="indefinite" path="M320 218C-58-187-58 623 320 218"/></circle>
<circle r="9" fill="#7ffaff"><animateMotion dur="7s" repeatCount="indefinite" path="M320 218C698-187 698 623 320 218"/></circle>
<circle cx="320" cy="218" r="42" fill="url(#halo)"><animate attributeName="opacity" values="1;0;0;0;0;0;1" dur="7s" repeatCount="indefinite"/></circle>`;

const legacy = `<defs><radialGradient id="cosmos" cx=".39" cy=".37" r=".7"><stop stop-color="#ffca82"/><stop offset=".4" stop-color="#8060af"/><stop offset=".8" stop-color="#344785"/><stop offset="1" stop-color="#132046"/></radialGradient></defs>
<circle cx="320" cy="305" r="258" fill="url(#cosmos)"/>
<g transform="translate(320 305)"><g stroke="url(#gold)" fill="none"><circle r="236" stroke-width="7"/><circle r="202" stroke-width="3"/><circle r="192" stroke-dasharray="2 18.106" stroke-width="9"/><circle r="166"/><ellipse rx="190" ry="75" transform="rotate(-25)"/></g>
<g font-family="serif" font-size="17" text-anchor="middle" fill="#fff4c7"><text x="0" y="-216">XII</text><text x="111" y="-186">I</text><text x="192" y="-105">II</text><text x="222" y="6">III</text><text x="192" y="117">IV</text><text x="111" y="198">V</text><text x="0" y="228">VI</text><text x="-111" y="198">VII</text><text x="-192" y="117">VIII</text><text x="-222" y="6">IX</text><text x="-192" y="-105">X</text><text x="-111" y="-186">XI</text></g>
<g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="110s" repeatCount="indefinite"/><path d="M0-179L10-145L3-154L0 42L-3-154L-10-145Z" fill="#ffda7d" stroke="#98542b"/></g>
<path d="M0 24L-6-106L-12-109L0-144L12-109L6-106Z" transform="rotate(-52)" fill="url(#gold)"/>
<path d="M0 40V-186" stroke="#95ffff" stroke-width="2"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="60s" repeatCount="indefinite"/></path>
<g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="130s" repeatCount="indefinite"/><circle cx="-135" cy="-108" r="19" fill="#ffdf79" stroke="#ffdb82" stroke-dasharray="3 7" stroke-width="11"/><path d="M128-130A24 24 0 1 0 157-98Q119-96 128-130" fill="#eafaff"/></g></g><path stroke="white" stroke-width="2" d="M0 0l48 -21" opacity="0"><animateTransform attributeName="transform" type="translate" values="520 75;520 75;105 245" dur="9s" repeatCount="indefinite" keyTimes="0;.91;1"/><animate attributeName="opacity" values="0;0;0;0;0;0;0;0;0;0;0;.9;0" dur="9s" repeatCount="indefinite"/></path>`;

const orbit = `<rect x="14" y="14" width="612" height="772" rx="28" fill="none" stroke="url(#gold)"/>
<use href="#sparks"/><use href="#sparks" transform="translate(640 46) scale(-1 1)" opacity=".65"/>
<g fill="none"><circle cx="320" cy="305" r="260" stroke="#ffda8c" stroke-dasharray="2 25.227" stroke-width="8"><animateTransform attributeName="transform" type="rotate" from="0 320 305" to="-360 320 305" dur="180s" repeatCount="indefinite"/></circle>
<circle cx="320" cy="305" r="242" stroke="#86efff" stroke-dasharray="25 12 2 12" opacity=".65"><animate attributeName="stroke-dashoffset" from="0" to="51" dur="9s" repeatCount="indefinite"/></circle></g>
<path d="M320 30l8 10-8 10-8-10ZM320 551l8 10-8 10-8-10ZM55 295l8 10-8 10-8-10ZM585 295l8 10-8 10-8-10Z" fill="url(#ice)" stroke="#ffdf9a"/>
<linearGradient id="arc"><stop stop-color="#ffe09f"/><stop offset="1" stop-color="#4afff8"/></linearGradient>
<g transform="rotate(-90 320 305)" fill="none"><circle cx="320" cy="305" r="251" stroke="#60768f" opacity=".56" stroke-width="4"/>
<circle cx="320" cy="305" r="251" stroke="url(#arc)" stroke-width="5" stroke-linecap="round" stroke-dasharray="`;

const tip = ` 1580"/></g><g transform="rotate(`;

const tipEnd = ` 320 305)"><circle cx="320" cy="54" r="23" fill="url(#glow)"/><use href="#star" x="320" y="54" fill="white"/></g>`;

const foot = `<g font-family="sans-serif" font-size="16" letter-spacing="2" fill="#ffda95"><text x="38" y="49">BANMAO QUANTUM</text><text text-anchor="end" x="602" y="49">#`;

const plate = `</text><rect x="40" y="560" width="560" height="204" rx="20" fill="url(#steel)" stroke="url(#gold)" stroke-width="3"/><rect x="48" y="568" width="544" height="188" rx="15" fill="#0c172a" stroke="#957047"/>
<path d="M77 623H563M77 706H563M335 641V691" stroke="#4a4c57"/>
<g transform="translate(92 596)" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><path d="`;

const tierLabel = `"/></g><text x="128" y="605" font-family="serif" font-weight="bold" font-size="25" fill="currentColor">`;

const progressLabel = `</text><g text-anchor="end" fill="#8efaff"><text x="554" y="603" font-size="20">`;

const phaseLabel = `%</text></g><g font-size="13" fill="#adc4df"><text x="80" y="648">UNLOCK UTC</text><text x="358" y="648">`;

const dateLabel = `</text></g><g font-size="20" letter-spacing="0" fill="#fff4d9"><text x="80" y="682">`;

const leftLabel = `</text><text x="358" y="682">`;

const assetsLabel = `</text></g><g stroke="#f6c969" fill="#8b5122" stroke-width="2"><ellipse cx="94" cy="739" rx="13" ry="4"/><ellipse cx="94" cy="733" rx="13" ry="4"/><ellipse cx="94" cy="727" rx="13" ry="4"/></g><g letter-spacing="0" font-size="12" font-weight="bold"><text x="114" y="739">TOKENS &#183; `;
const nftLabel = `</text><path d="M211 724L220 729V739L211 744L202 739V729Z" stroke="#edb9ff" fill="#805196"/><text x="228" y="739" fill="#efcaff">NFTs &#183; `;
const itemLabel = `</text><path d="M304 728L310 724L320 728L324 735L314 744L304 735Z" fill="#63cecd" stroke="#a9ffff"/><text x="331" y="739" fill="#a3ffec">ITEMS &#183; `;

const end = `</text></g><text x="554" y="740" text-anchor="end" fill="#affaff">ML-DSA-65</text></g></g></svg>`;

const tail = `
<g transform="translate(221 176) scale(.62)"><g><animateTransform attributeName="transform" type="rotate" values="0 495 448;9 495 448;0 495 448" dur="5s" repeatCount="indefinite"/><g stroke="#e78b38"><path d="M490 425Q579 430 564 323Q559 292 582 280" stroke-width="33" fill="none" stroke-linecap="round"/></g>
<path d="M498 425Q579 430 564 323Q559 292 582 280" stroke-dasharray="16 20" stroke="#b95921" stroke-width="33" fill="none"/>
<path d="M567 301Q570 289 582 280" stroke="#ffe5ad" stroke-width="33" stroke-linecap="round"/></g></g>`;

const solo = `<use href="#guardian" transform="translate(320 238)"/>`;

const pair = `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="3.9s" repeatCount="indefinite" /><use href="#guardian" transform="translate(220 250) rotate(-6) scale(.83)"/></g><g><animateTransform attributeName="transform" type="rotate" values="0 420 300;4 420 300;0 420 300" dur="5.1s" repeatCount="indefinite" /><use href="#guardian" transform="translate(420 244) rotate(6) scale(-.88 .88)"/></g>`;

const zz = `<g transform="translate(49 -30)" fill="#abfaff" font-family="sans-serif" font-weight="bold"><g><animateTransform attributeName="transform" type="translate" values="0 7;5 -14" dur="3s" repeatCount="indefinite" begin="-1s"/><animate attributeName="opacity" values="0;1;0" begin="-1s" dur="3s" repeatCount="indefinite"/><text x="76" y="179" font-size="20">z</text></g><g><animateTransform attributeName="transform" type="translate" values="0 7;5 -14" dur="3s" repeatCount="indefinite" begin="-2s"/><animate attributeName="opacity" values="0;1;0" begin="-2s" dur="3s" repeatCount="indefinite"/><text x="92" y="156" font-size="28">Z</text></g><g><animateTransform attributeName="transform" type="translate" values="0 7;5 -14" dur="3s" repeatCount="indefinite" begin="-3s"/><animate attributeName="opacity" values="0;1;0" begin="-3s" dur="3s" repeatCount="indefinite"/><text x="120" y="123" font-size="36">Z</text></g><animate attributeName="opacity" values="1;.45;1" dur="4s" repeatCount="indefinite"/></g>`;

const dream = `<g><animateTransform attributeName="transform" type="translate" values="0 0;6 -10;0 0" dur="4s" repeatCount="indefinite" /><animate attributeName="opacity" values="1;1;.1;1" dur="7s" repeatCount="indefinite"/><g fill="#96ecff" fill-opacity=".18" stroke="#a3f8ff"><circle cx="149" cy="180" r="6"/><circle cx="126" cy="164" r="10"/><circle cx="76" cy="132" r="30"/></g><use href="#coin" x="76" y="132"/></g>`;

const crown = `<use href="#crown" transform="translate(320 169) rotate(7)"/>`;

const crowns = `<use href="#crown" transform="translate(209 196) rotate(-6) scale(.8)"/><use href="#crown" transform="translate(430 185) rotate(6) scale(.8)"/>`;

// The raised lid, tray and jewelry share the closed chest's hardware.
const lid = `<g stroke-linejoin="round">
<defs>
<linearGradient id="velvet" x2="0" y2="1"><stop stop-color="#030b20"/><stop offset=".65" stop-color="#153469"/><stop offset="1" stop-color="#34658a"/></linearGradient>
<linearGradient id="beam" x2="0" y2="1"><stop stop-color="#ffe99e" stop-opacity="0"/><stop offset="1" stop-color="#ffda70" stop-opacity=".8"/></linearGradient>
<g id="royal"><path d="M-24 2L0-15 24 2 0 17Z" fill="#12182e" stroke="url(#trim)" stroke-width="2"/><path d="M-12-7L-6-3H6L12-7 10 4 0 11-10 4Z" fill="url(#gold)"/><path d="M-6 0L-2 2M6 0L2 2" stroke="#482117" stroke-width="2"/></g>
</defs>
<g stroke="url(#trim)" stroke-width="4">
<path d="M153 364L125 304Q121 278 162 272H462Q499 273 509 294L528 356Z" fill="url(#steel)"/>
<path d="M158 364L135 304Q133 284 168 284H463Q494 284 496 305L510 361Z" fill="url(#velvet)"/>
<path d="M167 351L149 305Q147 294 169 294H464Q481 295 483 308L496 351Z" fill="none" stroke-width="1.5"/>
<path d="M191 350L178 280H206L216 350M445 350L438 280H464L476 350" fill="url(#trim)"/>
<path d="M150 349H518L544 370 503 411H118L104 389Z" fill="url(#trim)"/>
<path d="M152 354H512L528 372 493 401H130L120 389Z" fill="url(#velvet)" stroke="#754525"/>
<path d="M160 367H500L516 381 491 399H134Z" fill="#122953" stroke="#3772a0" stroke-width="2"/>
<path d="M184 348H224M442 348H483" stroke-width="11"/>
</g>
<use href="#royal" transform="translate(317 316) scale(1.45)"/>
<use href="#bolt" x="196" y="311"/><use href="#bolt" x="455" y="311"/>
<path d="M250 318H275M360 318H385" stroke="url(#gold)" stroke-width="2"/>
`;
const velvet = `<g transform="translate(318 381) scale(1 .48)" fill="url(#trim)" stroke="#ffdf86">
<ellipse rx="68" ry="29" fill="#0e203b"/><ellipse rx="61" ry="24" fill="none" stroke-dasharray="2 5"/>
<circle cx="-18" cy="-7" r="5"/><circle cy="-13" r="6"/><circle cx="18" cy="-7" r="5"/>
<path d="M-19 10Q0-17 19 10Q20 18 0 14Q-20 18-19 10"/></g>
<ellipse cx="318" cy="380" rx="153" ry="32" fill="url(#glow)"><animate attributeName="opacity" values=".18;.5;.18" dur="6s" repeatCount="indefinite"/></ellipse>
<g fill="#ccffff"><use href="#star" x="177" y="375"/><use href="#star" x="461" y="369"/><animate attributeName="opacity" values=".4;1;.4" dur="5s" repeatCount="indefinite"/></g>`;
const rays = `<g><animate attributeName="opacity" values=".58;1;.58" dur="3.2s" repeatCount="indefinite"/>
<path d="M220 407L106 231 251 404 202 213 294 401 336 241 327 404 467 200 367 403 544 243 425 405Z" fill="url(#beam)"/>
<ellipse cx="282" cy="379" rx="190" ry="78" fill="url(#halo)"/><ellipse cx="419" cy="375" rx="125" ry="87" fill="url(#glow)"/></g>
<g fill="white"><animateTransform attributeName="transform" type="translate" values="0 8;0 -16;0 8" dur="3s" repeatCount="indefinite"/>
<use href="#star" x="147" y="340"/><use href="#star" x="281" y="349"/><use href="#star" x="472" y="305"/></g>`;
const bullion = `<defs><g id="pile"><path d="M-26 0H26V32Q0 44-26 32Z" fill="url(#gold)" stroke="#84441e" stroke-width="2"/><path d="M-26 8Q0 19 26 8M-26 16Q0 27 26 16M-26 24Q0 35 26 24" fill="none" stroke="#9a4b19" stroke-width="3"/><ellipse rx="26" ry="8" fill="url(#gold)" stroke="#fffacf" stroke-width="2"/></g></defs>
<use href="#pile" x="245" y="353"/><use href="#pile" x="196" y="366"/><use href="#pile" x="267" y="379"/>
<use href="#coin" transform="translate(220 385) scale(1.5) rotate(16)"/>
<g transform="translate(181 338) rotate(-18)"><g><animateTransform attributeName="transform" type="translate" values="0 5;0 -18;0 5" dur="2.7s" repeatCount="indefinite"/><use href="#coin" transform="scale(1.27)"/></g></g>
<path d="M280 399L285 380 309 372H347L353 388 335 403Z" stroke="#ffeb92" fill="url(#gold)"/><path d="M285 380H327L347 372H308Z" fill="#ffffbf"/>`;
const portrait = `<g transform="translate(348 364) rotate(12)"><g><animateTransform attributeName="transform" type="translate" values="0 2;0 -6;0 2" dur="4s" repeatCount="indefinite"/>
<rect x="-30" y="-43" width="60" height="86" rx="8" fill="#241842" stroke="url(#ice)" stroke-width="4"/>
<rect x="-24" y="-37" width="48" height="74" rx="5" fill="url(#velvet)" stroke="#ddcbff"/>
<use href="#guardian" transform="translate(0 -4) scale(.205)"/>
<path d="M-17 23H17M-10 28H10" stroke="#ffe897" stroke-width="2"/><use href="#star" x="24" y="-35" fill="white"/></g></g>`;
const amethysts = `<g transform="translate(436 368)"><g><animateTransform attributeName="transform" type="translate" values="0 0;0 -8;0 0" dur="3.8s" repeatCount="indefinite"/>
<use href="#gem" transform="translate(-26 14) rotate(-31) scale(.8)"/><use href="#gem" transform="translate(30 12) rotate(37) scale(.9)"/>
<path d="M0-51L24-13 16 22 0 36-22 9-20-19Z" stroke="#f7dbff" stroke-width="2" fill="#9a51f6"/>
<path d="M0-51L-7-6-20-19ZM-7-6L24-13 0 36Z" fill="#ecbdff"/><path d="M0 36L-22 9-7-6ZM0-51L24-13 10-10Z" fill="#5739d0"/>
<use href="#star" x="-8" y="-7" fill="white"/></g></g>`;
const openFace = `<g transform="translate(0 19)">
<g stroke="url(#trim)" stroke-width="4">
<path d="M499 379L540 353V455L501 488Z" fill="#142039"/>
<path d="M125 378H499V485H125Z" fill="url(#steel)"/>
<path d="M139 408H485V469H139Z" fill="#091729"/>
<path d="M119 378H506L542 353V380L506 401H119ZM119 469H505L541 444V463L505 490H119Z" fill="url(#trim)"/>
<path d="M128 390H505L539 368" stroke="#fff6ac"/>
<path d="M159 398H194V474H159ZM430 398H465V474H430Z" fill="url(#trim)"/></g>
<use href="#bolt" x="176" y="453"/><use href="#bolt" x="447" y="453"/>
<path d="M254 437H370L355 457H270Z" fill="url(#steel)" stroke="url(#trim)"/>
<use href="#royal" transform="translate(313 426) scale(1.72)"/>
`;
const lidDefs = `<ellipse cx="320" cy="506" rx="267" ry="29" fill="#020512"/>
<defs>
<linearGradient id="trim" x2=".2" y2="1"><stop stop-color="#fffbe0"/><stop offset=".18" stop-color="currentColor"/><stop offset=".46" stop-color="#5b3623"/><stop offset=".71" stop-color="currentColor"/><stop offset="1" stop-color="#ffefac"/></linearGradient>
<g id="bolt"><circle r="6" cy="2" fill="#291a1b"/><circle r="5" fill="url(#gold)"/><circle cx="-1" cy="-1" r="2" fill="#fff6c7"/></g>

<path id="shackle" d="M-26 0V-37A26 26 0 0 1 26-37V-34" fill="none"/>
</defs>`;
const clasps = `<path d="M132 480H494" stroke="#754a29" stroke-width="3"/><use href="#bolt" x="138" y="480"/><use href="#bolt" x="487" y="480"/><use href="#bolt" x="138" y="388"/><use href="#bolt" x="487" y="388"/><path d="M130 390H499" stroke="#fffcca" stroke-width="5" stroke-dasharray="43 400"><animate attributeName="stroke-dashoffset" values="45;-400;-400" dur="7s" repeatCount="indefinite"/></path>
<g transform="translate(205 423) scale(.78)">
<animateTransform attributeName="transform" type="rotate" additive="sum" values="10;18;10" dur="4s" repeatCount="indefinite"/><circle r="103" fill="url(#halo)"/>
<use href="#shackle" transform="rotate(-25 -26 -15)" stroke="#170e10" stroke-width="23"/><use href="#shackle" transform="rotate(-25 -26 -15)" stroke="url(#gold)" stroke-width="15"/>
<path d="M-47-7L-34-20H34L47-7V32L0 60L-47 32Z" fill="url(#gold)" stroke="#ffecad" stroke-width="3"/>
<path d="M-36-3L-30-11H30L36-3V26L0 49L-36 26Z" fill="#502811" stroke="#ffd779"/>
<g fill="#ffdb7e"><animateTransform attributeName="transform" type="scale" values="1;1.16;1;1" keyTimes="0;.2;.4;1" dur="2s" repeatCount="indefinite"/><circle cx="-16" cy="10" r="5"/><circle cy="4" r="6"/><circle cx="16" cy="10" r="5"/>
<path d="M-16 27Q0 0 16 27Q17 33 9 32L0 30L-9 32Q-17 33-16 27"/></g>
<use href="#star" x="-34" y="-14" fill="white"/><circle cy="17" r="22" stroke="#ffe49a" fill="none"><animate attributeName="r" values="18;39;39" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0;0" dur="2s" repeatCount="indefinite"/></circle></g>
<g transform="translate(420 423) scale(.78)">
<animateTransform attributeName="transform" type="rotate" additive="sum" values="-10;-19;-10" dur="4.5s" repeatCount="indefinite"/><circle r="124" fill="url(#glow)"><animate attributeName="opacity" values=".5;1;.5" dur="3s" repeatCount="indefinite"/></circle>
<use href="#shackle" transform="rotate(-25 -26 -15)" stroke="#0b1c30" stroke-width="23"/><use href="#shackle" transform="rotate(-25 -26 -15)" stroke="url(#ice)" stroke-width="15"/>
<path d="M0-34L46-8V39L0 65L-46 39V-8Z" fill="url(#ice)" stroke="#b7fbff" stroke-width="2"/>
<circle cy="15" r="40" fill="#052443"/>
<circle cy="15" r="34" stroke="#5afaff" stroke-dasharray="22 5" fill="none" stroke-width="3"><animateTransform attributeName="transform" type="rotate" from="0 0 15" to="360 0 15" dur="16s" repeatCount="indefinite"/></circle><circle cy="15" r="38" fill="none" stroke="#ddffff" stroke-dasharray="3 17"><animateTransform attributeName="transform" type="rotate" values="360 0 15;0 0 15" dur="9s" repeatCount="indefinite" /></circle>
<clipPath id="lens"><circle cy="15" r="31"/></clipPath><g clip-path="url(#lens)"><path fill="#8196a7" d="M15-1h4v11h-4zM15 21h4v11h-4zM21-1h2v11h-2zM21 21h2v11h-2z"/><g fill="white"><path d="M2 -1h11v11h-11zM70 -1h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.00s" dur="3.6s" repeatCount="indefinite"/></path><path d="M2 21h11v11h-11zM70 21h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.18s" dur="3.6s" repeatCount="indefinite"/></path><path d="M-9 10h11v11h-11zM59 10h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.36s" dur="3.6s" repeatCount="indefinite"/></path><path d="M-20 -1h11v11h-11zM48 -1h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.54s" dur="3.6s" repeatCount="indefinite"/></path><path d="M-20 21h11v11h-11zM48 21h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.72s" dur="3.6s" repeatCount="indefinite"/></path></g></g></g></g></g>`;
const loose = `<g transform="translate(104 491) rotate(-10) scale(1.48)"><g><animateTransform attributeName="transform" type="scale" values="1 1;1 1;.08 1;1 1;1 1" dur="8s" repeatCount="indefinite" keyTimes="0;.75;.8;.85;1"/><use href="#coin"/></g></g><use href="#coin" transform="translate(80 514) scale(1.4 .53)"/><use href="#coin" transform="translate(527 500) rotate(12) scale(1.24)"/>`;

const box = `<ellipse cx="320" cy="484" rx="267" ry="29" fill="#020512"/>
<defs>
<linearGradient id="trim" x2=".2" y2="1"><stop stop-color="#fffbe0"/><stop offset=".18" stop-color="currentColor"/><stop offset=".46" stop-color="#5b3623"/><stop offset=".71" stop-color="currentColor"/><stop offset="1" stop-color="#ffefac"/></linearGradient>
<g id="bolt"><circle r="6" cy="2" fill="#291a1b"/><circle r="5" fill="url(#gold)"/><circle cx="-1" cy="-1" r="2" fill="#fff6c7"/></g>
<g id="strap" stroke="url(#trim)" stroke-width="2">
<path d="M159 383V347Q163 302 207 302H239Q199 307 194 348V383ZM159 398H194V474H159Z" fill="url(#trim)"/>
<path d="M169 373V348Q174 318 195 314Q180 330 182 373Z" fill="#704128"/>
<use href="#bolt" x="176" y="414"/><use href="#bolt" x="176" y="453"/></g>
<path id="shackle" d="M-26 0V-27A26 26 0 0 1 26-27V0" fill="none"/>
</defs>
<g stroke="url(#trim)" stroke-width="4" stroke-linejoin="round">
<path d="M135 391V343L173 301L462 295Q534 291 538 347V456L501 488Z" fill="#142039"/>
<path d="M491 341L536 326L540 357L497 382Z" fill="url(#trim)"/>
<path d="M125 388V361Q126 300 193 300H431Q498 300 499 361V485H125Z" fill="url(#steel)"/>
<path d="M139 370Q137 318 192 315H437Q483 319 483 370Z" fill="#15223b"/>
<path d="M139 408H485V469H139Z" fill="#091729"/>
<path d="M119 378H506L542 353V380L506 401H119ZM119 469H505L541 444V463L505 490H119Z" fill="url(#trim)"/>
<path d="M128 390H505L539 368" stroke="#fff6ac"/>
<path d="M234 346L313 320L391 346L313 370Z" fill="url(#steel)"/>
<path d="M293 333L313 341L333 333L330 351L313 362L296 351Z" fill="url(#gold)"/><path d="M300 344L309 347L306 349ZM326 344L317 347L320 349Z" stroke="none" fill="#22182a"/>
</g>
<use href="#strap"/><use href="#strap" transform="translate(624 0) scale(-1 1)"/>
<path d="M197 419L236 458H387L426 419M195 436L224 466H399L428 436" stroke="url(#gold)" stroke-width="2" fill="none"/>
<path d="M132 480H494" stroke="#754a29" stroke-width="3"/><use href="#bolt" x="138" y="480"/><use href="#bolt" x="487" y="480"/><use href="#bolt" x="138" y="388"/><use href="#bolt" x="487" y="388"/><path d="M130 390H499" stroke="#fffcca" stroke-width="5" stroke-dasharray="43 400"><animate attributeName="stroke-dashoffset" values="45;-400;-400" dur="7s" repeatCount="indefinite"/></path>
<g transform="translate(239 395)">
<circle r="103" fill="url(#halo)"/>
<use href="#shackle" stroke="#170e10" stroke-width="23"/><use href="#shackle" stroke="url(#gold)" stroke-width="15"/>
<path d="M-47-7L-34-20H34L47-7V32L0 60L-47 32Z" fill="url(#gold)" stroke="#ffecad" stroke-width="3"/>
<path d="M-36-3L-30-11H30L36-3V26L0 49L-36 26Z" fill="#502811" stroke="#ffd779"/>
<g fill="#ffdb7e"><animateTransform attributeName="transform" type="scale" values="1;1.16;1;1" keyTimes="0;.2;.4;1" dur="2s" repeatCount="indefinite"/><circle cx="-16" cy="10" r="5"/><circle cy="4" r="6"/><circle cx="16" cy="10" r="5"/>
<path d="M-16 27Q0 0 16 27Q17 33 9 32L0 30L-9 32Q-17 33-16 27"/></g>
<use href="#star" x="-34" y="-14" fill="white"/><circle cy="17" r="22" stroke="#ffe49a" fill="none"><animate attributeName="r" values="18;39;39" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0;0" dur="2s" repeatCount="indefinite"/></circle></g>
<g transform="translate(388 395)">
<circle r="124" fill="url(#glow)"><animate attributeName="opacity" values=".5;1;.5" dur="3s" repeatCount="indefinite"/></circle>
<use href="#shackle" stroke="#0b1c30" stroke-width="23"/><use href="#shackle" stroke="url(#ice)" stroke-width="15"/>
<path d="M0-34L46-8V39L0 65L-46 39V-8Z" fill="url(#ice)" stroke="#b7fbff" stroke-width="2"/>
<circle cy="15" r="40" fill="#052443"/>
<circle cy="15" r="34" stroke="#5afaff" stroke-dasharray="22 5" fill="none" stroke-width="3"><animateTransform attributeName="transform" type="rotate" from="0 0 15" to="360 0 15" dur="16s" repeatCount="indefinite"/></circle><circle cy="15" r="38" fill="none" stroke="#ddffff" stroke-dasharray="3 17"><animateTransform attributeName="transform" type="rotate" values="360 0 15;0 0 15" dur="9s" repeatCount="indefinite" /></circle>
<clipPath id="lens"><circle cy="15" r="31"/></clipPath><g clip-path="url(#lens)"><path fill="#8196a7" d="M15-1h4v11h-4zM15 21h4v11h-4zM21-1h2v11h-2zM21 21h2v11h-2z"/><g fill="white"><path d="M2 -1h11v11h-11zM70 -1h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.00s" dur="3.6s" repeatCount="indefinite"/></path><path d="M2 21h11v11h-11zM70 21h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.18s" dur="3.6s" repeatCount="indefinite"/></path><path d="M-9 10h11v11h-11zM59 10h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.36s" dur="3.6s" repeatCount="indefinite"/></path><path d="M-20 -1h11v11h-11zM48 -1h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.54s" dur="3.6s" repeatCount="indefinite"/></path><path d="M-20 21h11v11h-11zM48 21h11v11h-11z"><animateTransform attributeName="transform" type="translate" values="0 0;-68 0;-68 0" keyTimes="0;.12;1" begin="0.72s" dur="3.6s" repeatCount="indefinite"/></path></g></g></g><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;34 0;34 0" dur="8s" repeatCount="indefinite" keyTimes="0;.45;.54;1"/><circle cx="279" cy="390" r="5" fill="#ffd761"><animate attributeName="opacity" values="0;0;0;0;1;0;0;0;0" dur="8s" repeatCount="indefinite"/></circle></g><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;-35 0;-35 0" dur="8s" repeatCount="indefinite" keyTimes="0;.45;.54;1"/><circle cx="348" cy="390" r="5" fill="#5afaff"><animate attributeName="opacity" values="0;0;0;0;1;0;0;0;0" dur="8s" repeatCount="indefinite"/></circle></g><g><animate attributeName="opacity" values="0;0;0;0;1;0;0;0;0" dur="8s" repeatCount="indefinite"/><use href="#star" x="313" y="390" fill="white"/></g>
<g transform="translate(104 473) rotate(-10) scale(1.48)"><g><animateTransform attributeName="transform" type="scale" values="1 1;1 1;.08 1;1 1;1 1" dur="8s" repeatCount="indefinite" keyTimes="0;.75;.8;.85;1"/><use href="#coin"/></g></g><use href="#coin" transform="translate(80 495) scale(1.4 .53)"/><use href="#coin" transform="translate(527 481) rotate(12) scale(1.24)"/>`;

const paws = `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -9;0 0;0 0" dur="8s" repeatCount="indefinite" keyTimes="0;.71;.74;.77;1"/><use href="#paw" x="238" y="315"/></g><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -9;0 0;0 0" dur="9s" repeatCount="indefinite" keyTimes="0;.71;.74;.77;1"/><use href="#paw" x="402" y="315"/></g>`;

const twins = `<g transform="translate(0 314) scale(1 .86)"><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -9;0 0;0 0" dur="8s" repeatCount="indefinite" keyTimes="0;.71;.74;.77;1"/><use href="#paw" x="175"/></g><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -9;0 0;0 0" dur="9s" repeatCount="indefinite" keyTimes="0;.71;.74;.77;1"/><use href="#paw" x="261"/></g><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -9;0 0;0 0" dur="10s" repeatCount="indefinite" keyTimes="0;.71;.74;.77;1"/><use href="#paw" x="374"/></g><g><animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -9;0 0;0 0" dur="11s" repeatCount="indefinite" keyTimes="0;.71;.74;.77;1"/><use href="#paw" x="459"/></g></g>`;

const bow = `<g transform="translate(313 337) scale(.85 .74)" stroke="#ffb4a0" stroke-width="2" fill="url(#silk)"><g><animateTransform attributeName="transform" type="rotate" values="-3;3;-3" dur="4s" repeatCount="indefinite" />
<path d="M-9 0L-40 42L-20 35L-16 49L3 3L16 49L20 35L40 42L9 0"/>
<path d="M0 0Q-56-49-54-9Q-55 24 0 5Q55 24 54-9Q56-49 0 0" fill="#fa375d"/>
<path d="M-40-9L0 3L40-9" fill="none"/><path d="M0 15C-28-4-8-19 0-8C8-19 28-4 0 15" fill="#ff5477" stroke="#ffe097"/></g></g>`;

const ready = `<g><animate attributeName="opacity" values="1;.38;1" dur="2.3s" repeatCount="indefinite"/><ellipse cx="318" cy="390" rx="145" ry="24" fill="url(#halo)"/><use href="#star" x="292" y="351" fill="white"/><use href="#star" x="436" y="377" fill="#aff"/></g>`;

const badges = ["M0-17L15-10V1Q13 13 0 18Q-13 13-15 1V-10Z","M0 12L-18-9L-5-6L0 1L5-6L18-9Z","M0-18L5-6L18-5L8 4L11 17L0 10L-11 17L-8 4L-18-5L-5-6Z","M0-17L15-8V8L0 17L-15 8V-8ZM0-9L8 0L0 9L-8 0Z","M-18-5L-10-14H10L18-5L0 17ZM-18-5H18M-7-5L0 17L7-5","M-14 12L-18-10L-7-3L0-15L7-3L18-10L14 12ZM-14 6H14","M0 17Q-23 10-6-10L-4-1Q3-7 2-19Q27 8 0 17Z","M0 0C-24-32-24 32 0 0S24 32 0 0Z","M-10 0A10 10 0 1 0 10 0A10 10 0 1 0-10 0M0-14V-20M0 14V20M14 0H20M-14 0H-20M10 10L14 14M-10-10L-14-14M-10 10L-14 14M10-10L14-14"];
const openColor = `">`;

const stars = `<use href="#sparks" transform="translate(`;

const starsEnd = ` 17)" opacity=".7"/>`;

export const tiers = ["BRONZE","SILVER","GOLD","PLATINUM","DIAMOND","LEGENDARY","MYTHIC","ETERNAL","GENESIS"];
const colors = ["#eca879","#cfdef5","#ffd164","#c2fff5","#68daff","#cf99ff","#ffa557","#acbcff","#fff1bb"];
const stages = ["SEALED","SLEEPING","DREAMING","WAKING","READY"];
export const tierDays = [0,90,365,1095,1825,3650,9125,18250,36500];

export function chest(style:number, progress:number, tier:number, id=128, unlock=0, count:number|bigint=3n+(2n<<64n)+(1n<<128n), remaining=Math.floor(Math.max(30,tierDays[tier])*86400*(100-progress)/100), opened=false) {
  const two=style>=2;
  const phase=progress<5?0:progress<75?1:progress<95?2:progress<100?3:4;
  const date=unlock ? new Date(unlock*1000).toISOString().slice(0,16).replace("T"," ") : "NO TIME LOCK";
  const n=(unit:number)=>Math.floor(remaining/unit);
  const units=BigInt(count), empty=units===0n;
  const raised=opened||empty;
  const tokens=BigInt.asUintN(64,units)>0n,nfts=BigInt.asUintN(64,units>>64n)>0n,items=units>>128n>0n;
  const left=raised?"UNLOCKED":!unlock?"NO TIME LOCK":progress===100?"READY TO OPEN":
    n(31536000)?n(31536000)+"Y "+n(86400)%365+"D LEFT":
    n(86400)?n(86400)+"D "+n(3600)%24+"H LEFT":
    n(3600)?n(3600)+"H "+n(60)%60+"M LEFT":Math.ceil(remaining/60)+"M LEFT";
  return [
    head,phase===1||phase===2?sleep:phase===3?wink:awake,sky,colors[tier],openColor,
    [cave,gift,shared,legacy][style],stars,id%47,starsEnd,orbit,Math.floor(progress*1577/100),tip,Math.floor(progress*360/100),tipEnd,tail,
    raised?'<g transform="translate(0 -19)">':"",two?pair:solo,phase===1?zz:phase===2?dream:"",tier>=5?(two?crowns:crown):"",
    raised?["</g>",lidDefs,lid,empty?velvet:rays,tokens?bullion:"",nfts?portrait:"",items?amethysts:"",openFace,clasps,tokens?loose:""].join(""):box+(phase===4?ready:""),raised?'<g transform="translate(0 -30)">':"",two?twins:paws,raised?"</g>":"",BigInt(count)!==0n&&!opened&&style===1?bow:"",foot,id,plate,badges[tier],tierLabel,tiers[tier],
    progressLabel,progress,phaseLabel,BigInt(count)===0n?"EMPTY":opened?"OPEN":stages[phase],dateLabel,date,leftLabel,left,assetsLabel,BigInt.asUintN(64,BigInt(count)),nftLabel,BigInt.asUintN(64,BigInt(count)>>64n),itemLabel,BigInt(count)>>128n,end,
  ].join("");
}

// Website-only illustrations shown after confirmed transactions.
export function guardianReceipt(forged: boolean) {
  const backdrop = sky.split("</defs>")[0] + "</defs>";
  const sparkles = Array.from({length: 16}, (_,i) =>
    `<use href="#star" x="${28+i*39}" y="${40+(i*71)%145}" fill="${i%2?"#ffe59a":"#66faff"}">
      <animateTransform attributeName="transform" type="translate" values="0 10;0 -24;0 10" dur="${1.5+i%3}s" repeatCount="2"/>
    </use>`).join("");
  const key = `<g transform="translate(365 155) rotate(-24)" stroke="url(#ice)" stroke-width="13" fill="none">
    <circle r="22"/><path d="M22 0H160V23M128 0V27" stroke="#58edff"/>
    <g transform="translate(140 -5)"><animateTransform attributeName="transform" type="rotate" values="0 140 -5;-32 140 -5;0 140 -5" dur="1s" repeatCount="3" additive="sum"/>
      <path d="M0 -23L-68 -65" stroke="#b67832"/><path d="M-22 -10L8 -56" stroke="url(#gold)" stroke-width="25"/>
    </g></g>`;
  return [
    head.replace('height="800" viewBox="0 0 640 800"', 'height="224" viewBox="0 0 640 224"'),
    awake, backdrop, sparkles,
    `<g transform="translate(${forged?240:320} 146) scale(.73)">
      <g><animateTransform attributeName="transform" type="translate" values="0 0;0 -26;0 0" dur=".85s" repeatCount="3"/>
      <use href="#guardian"/><use href="#paw" x="-108" y="30"/><use href="#paw" x="108" y="30"/></g></g>`,
    forged ? key : "", "</svg>",
  ].join("");
}
