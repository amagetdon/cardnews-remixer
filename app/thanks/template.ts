/** 후기 참여 선물 안내 화면 (그림은 public/thanks) — 코드·쿠폰 값은 공개 저장소에 두지 않고 route.ts 가 넣는다 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function thanksHtml({ code, coupon, appUrl, externalUrl }: { code: string; coupon: string; appUrl: string; externalUrl: string | null }) {
  return `<!doctype html><html lang="ko"><head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>돈작가 | 후기 참여 선물</title>
<script>
const couponURL = "https://donjakga-book.vercel.app/";
const appURL = ${JSON.stringify(appUrl)};
const appExternalURL = ${JSON.stringify(externalUrl)};
</script>
<style>
*{box-sizing:border-box}body{margin:0;background:#050b20;font-family:system-ui,sans-serif}
main{width:min(100%,460px);margin:auto;position:relative}
svg{display:block;width:100%;height:auto}
.tap{cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
.tap:focus-visible .surface{stroke:#538aff;stroke-width:3px}
.tap:hover .surface{filter:brightness(.96)}
.tap:active{opacity:.77}
.copy.done .surface{fill:#bcd6ff}
[id^=value]{user-select:all;-webkit-user-select:all}
output{position:fixed;bottom:8%;left:50%;transform:translateX(-50%);width:max-content;max-width:90%;background:#102453;color:#fff;padding:13px 18px;border:1px solid #93b5ff60;border-radius:14px;font-size:14px;text-align:center;pointer-events:none;box-shadow:0 6px 30px #0004}
output:empty{display:none}
@media(min-width:540px){body{display:grid;align-items:center;min-height:100svh;background:#030717}main{width:min(460px,max(370px,47svh));border-radius:25px;overflow:hidden}}
</style></head><body>
<main aria-label="돈작가 후기 참여 선물"><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 390 802" font-family="Pretendard,Apple SD Gothic Neo,Noto Sans CJK KR,Malgun Gothic,sans-serif" lang="ko">
<defs>
<linearGradient id="bg" x2="0" y2="1"><stop stop-color="#0a1c4d"/><stop offset=".51" stop-color="#091538"/><stop offset="1" stop-color="#050b20"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#225ef9"/><stop offset=".46" stop-color="#1543bb" stop-opacity=".56"/><stop offset="1" stop-color="#1033a4" stop-opacity="0"/></radialGradient>
<linearGradient id="stub" x2=".6" y2="1"><stop stop-color="#2355dd"/><stop offset=".5" stop-color="#103298"/><stop offset="1" stop-color="#0a2061"/></linearGradient>
<linearGradient id="paper" x2=".25" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#f0f5ff"/></linearGradient>
<linearGradient id="gold" x2="1" y2=".35"><stop stop-color="#ffe787"/><stop offset="1" stop-color="#ffcf48"/></linearGradient>
<clipPath id="ticket"><path d="M19 0H92a8 8 0 0 0 16 0H335q19 0 19 19v117q0 19-19 19H108a8 8 0 0 0-16 0H19Q0 155 0 136V19Q0 0 19 0Z"/></clipPath>
</defs>
<rect width="390" height="802" fill="url(#bg)"/>
<ellipse cx="195" cy="88" rx="280" ry="190" fill="url(#glow)"/>
<g stroke="#8dc1ff" stroke-width=".6" fill="none" opacity=".24" transform="rotate(-16 195 88)">
<ellipse cx="195" cy="88" rx="210" ry="45"/><ellipse cx="195" cy="88" rx="222" ry="53" opacity=".6"/></g>
<circle cx="0.0518888281899918" cy="39.19963814001513" r="0.9184969057182302" opacity="0.5544671662032917" fill="#afcfff"/><circle cx="22.24678404268193" cy="119.90282381787097" r="0.8797947042993246" opacity="0.42116409711593955" fill="#afcfff"/><circle cx="213.73517069673872" cy="147.70335234501556" r="0.6416050197284692" opacity="0.5716407290807184" fill="#afcfff"/><circle cx="49.300244724983465" cy="97.5624959084962" r="0.9725206263933892" opacity="0.1425497090828371" fill="#afcfff"/><circle cx="159.7204164321164" cy="21.724281487858054" r="0.6403561534082314" opacity="0.21088537966408089" fill="#afcfff"/><circle cx="37.932010655259724" cy="112.07259428131981" r="0.2107124892811815" opacity="0.5650586133939488" fill="#afcfff"/><circle cx="150.0864840718389" cy="158.99301034817145" r="0.6788926714467316" opacity="0.20064362672187558" fill="#afcfff"/><circle cx="28.075735922006764" cy="152.75985752267758" r="0.604136000575561" opacity="0.6378306708195389" fill="#afcfff"/><circle cx="180.06334799344808" cy="133.94485768300706" r="0.6363832322584386" opacity="0.44159055898971417" fill="#afcfff"/><circle cx="294.3937050944165" cy="142.59039135491028" r="0.9204902209669772" opacity="0.2495938492145361" fill="#afcfff"/><circle cx="77.86781153076693" cy="116.75690769625683" r="0.4424427912069684" opacity="0.5596655812578581" fill="#afcfff"/><circle cx="29.568150616049834" cy="39.119561681113936" r="0.8271216765638076" opacity="0.16081101660654462" fill="#afcfff"/><circle cx="248.06707964654413" cy="69.55298674737709" r="0.22584954031084178" opacity="0.20314880264138283" fill="#afcfff"/><circle cx="16.44449529072479" cy="111.78710333620529" r="0.2913789509755461" opacity="0.5719236516728642" fill="#afcfff"/><circle cx="105.61024937108635" cy="43.186040653468126" r="0.5880570687530828" opacity="0.15538865552069092" fill="#afcfff"/><circle cx="147.850002189097" cy="95.7636089677753" r="0.8604188746355561" opacity="0.3602511998732813" fill="#afcfff"/><circle cx="301.43720267873124" cy="66.00220502168042" r="0.645788129370561" opacity="0.4220787907401467" fill="#afcfff"/><circle cx="43.6769772338108" cy="42.1198902493901" r="0.6352175197262399" opacity="0.4158165885116051" fill="#afcfff"/><circle cx="277.0523359100578" cy="88.79282127357686" r="0.20484983888680575" opacity="0.605701092568087" fill="#afcfff"/><circle cx="388.697093878266" cy="141.33700203771565" r="1.0038810885762242" opacity="0.18860819330839823" fill="#afcfff"/><circle cx="28.428700686632048" cy="21.781089941869066" r="0.42928828339990616" opacity="0.505944862536129" fill="#afcfff"/><circle cx="296.4784835402288" cy="116.57152529180587" r="0.6384442317711395" opacity="0.3126420662610988" fill="#afcfff"/><circle cx="386.4057377150309" cy="17.550786930858525" r="1.019665993363441" opacity="0.24788498689787697" fill="#afcfff"/><circle cx="377.2310944633703" cy="120.45838772713131" r="0.24159126753992927" opacity="0.3384769913733364" fill="#afcfff"/><circle cx="2.0955087487099266" cy="50.743024533960515" r="0.6916345839349713" opacity="0.17208840168644135" fill="#afcfff"/><circle cx="52.325358014705294" cy="158.4628139056558" r="0.9502187680919743" opacity="0.15641690275464995" fill="#afcfff"/><circle cx="239.16344805115992" cy="119.20987618025852" r="0.7447627552062099" opacity="0.4321951887068316" fill="#afcfff"/><circle cx="33.40244678938875" cy="78.71089594006114" r="0.40496298142474285" opacity="0.514907034046439" fill="#afcfff"/><circle cx="166.8909138752571" cy="23.661172410315448" r="0.7290722599155606" opacity="0.3036301746236301" fill="#afcfff"/><circle cx="279.2586745132034" cy="102.38477488718218" r="0.3275590333750281" opacity="0.25297699497685633" fill="#afcfff"/><circle cx="213.26593201759547" cy="110.88775301207218" r="0.24334423381059628" opacity="0.16235244757605366" fill="#afcfff"/><circle cx="178.18980805025893" cy="11.110891067940225" r="1.0026159761485718" opacity="0.18081151424013614" fill="#afcfff"/><circle cx="29.339875476127432" cy="66.09657212165025" r="0.2670150680081058" opacity="0.18419878395469805" fill="#afcfff"/><circle cx="216.72144495729424" cy="96.75901523733467" r="0.675022468680992" opacity="0.44749198017059455" fill="#afcfff"/><circle cx="193.2830453865617" cy="84.33813533947718" r="1.0348467048419856" opacity="0.33488882966101585" fill="#afcfff"/><circle cx="12.420084519507403" cy="40.163708240801334" r="0.5863117028662523" opacity="0.4096598094281088" fill="#afcfff"/><circle cx="279.31279366803955" cy="157.5396094124483" r="0.5492956973841859" opacity="0.45370433732574084" fill="#afcfff"/><circle cx="111.59807529374868" cy="50.58805819907601" r="0.9552411390958546" opacity="0.31608104434613193" fill="#afcfff"/><circle cx="55.58424407876294" cy="65.71481659902018" r="0.5631577877854732" opacity="0.5027393428621532" fill="#afcfff"/><circle cx="60.10161315561347" cy="11.838058619684569" r="0.682611673992412" opacity="0.4791652835808533" fill="#afcfff"/><circle cx="83.19085755068383" cy="16.49054825887575" r="0.7255897523255972" opacity="0.3767329586840854" fill="#afcfff"/><circle cx="188.12745256727908" cy="54.52261413099366" r="0.4128876184871828" opacity="0.35546592390884924" fill="#afcfff"/><circle cx="41.83735202152158" cy="161.9033863292557" r="0.39567427970267566" opacity="0.16913160081446713" fill="#afcfff"/><circle cx="221.11116656153985" cy="125.72431376097926" r="0.37686851603298843" opacity="0.24959701476134222" fill="#afcfff"/><circle cx="117.7703204088706" cy="49.2786373678961" r="0.46656328852594053" opacity="0.5249163915891742" fill="#afcfff"/><circle cx="367.3450794384559" cy="114.3910776238847" r="0.8392492827443636" opacity="0.576001698764042" fill="#afcfff"/><circle cx="30.413345438620702" cy="109.43094006433661" r="0.6701097115036612" opacity="0.3748694657137941" fill="#afcfff"/><circle cx="98.33268880300815" cy="105.34645696978386" r="0.2097406474918782" opacity="0.45264993637457956" fill="#afcfff"/><circle cx="80.6104856685784" cy="149.15850481631165" r="0.921939039682941" opacity="0.5862456171988721" fill="#afcfff"/><circle cx="67.56619608382051" cy="125.58861130270577" r="0.5983231318641096" opacity="0.15032489981983085" fill="#afcfff"/><circle cx="277.94345392284146" cy="155.62716276553795" r="0.8642524719071818" opacity="0.2570277398624587" fill="#afcfff"/><circle cx="183.9179012570148" cy="152.4503251884367" r="0.31580196233270785" opacity="0.5276024487370636" fill="#afcfff"/><circle cx="295.766942871626" cy="6.388379506016327" r="0.8835554456261709" opacity="0.6088409556582761" fill="#afcfff"/><circle cx="187.4563114845456" cy="67.34795396372115" r="0.860861012181668" opacity="0.22627823928663426" fill="#afcfff"/><circle cx="238.77576784639422" cy="1.8431083633765153" r="0.7177947215585945" opacity="0.30877684982902226" fill="#afcfff"/><circle cx="24.386307282553197" cy="153.5144580684204" r="0.9450135093391936" opacity="0.1963138366939099" fill="#afcfff"/><circle cx="49.98998590744565" cy="51.79759566383324" r="0.49796249240076285" opacity="0.4493142181212615" fill="#afcfff"/><circle cx="153.0479730307348" cy="96.74085326899815" r="0.8120045677348993" opacity="0.2077651278058836" fill="#afcfff"/><circle cx="96.37727511412338" cy="60.80828705095141" r="0.7575204550556469" opacity="0.5659644970977514" fill="#afcfff"/><circle cx="258.977041430295" cy="96.67811012485907" r="0.5123333628346833" opacity="0.5295896053079467" fill="#afcfff"/><circle cx="384.37230799550764" cy="78.90553785250779" r="1.005834241167565" opacity="0.5107852678796209" fill="#afcfff"/><circle cx="80.99793958989807" cy="98.9064977210511" r="1.0372356509031895" opacity="0.45786359947075306" fill="#afcfff"/><circle cx="280.13722870970946" cy="79.34073179091361" r="0.20859836386917083" opacity="0.14777035948250927" fill="#afcfff"/><circle cx="57.32386689974175" cy="60.539341890504275" r="0.5621161484914441" opacity="0.19267764913508562" fill="#afcfff"/><circle cx="234.93676003764233" cy="94.54591830938398" r="0.616034168338419" opacity="0.2539517378592639" fill="#afcfff"/><circle cx="20.143650486200887" cy="14.61384046665106" r="0.716230208154875" opacity="0.34256046902507564" fill="#afcfff"/><circle cx="385.35217833488815" cy="116.65172195185521" r="0.740163964494208" opacity="0.4677537084220693" fill="#afcfff"/><circle cx="147.43308728906933" cy="101.2591774013169" r="0.358707206886591" opacity="0.19629834626628942" fill="#afcfff"/><circle cx="244.72927314449535" cy="95.72400195511244" r="0.8518417508349949" opacity="0.5708697265344065" fill="#afcfff"/><circle cx="80.62039782787691" cy="54.06760169010032" r="0.35454436559441704" opacity="0.5542580277539129" fill="#afcfff"/><circle cx="116.00434501003677" cy="31.934392031251633" r="0.4218544509596445" opacity="0.5118044528792633" fill="#afcfff"/><circle cx="58.07965633369967" cy="155.26703610609613" r="0.4717738547230949" opacity="0.5395902260577261" fill="#afcfff"/><circle cx="84.69701415146562" cy="1.156400131600164" r="0.2697256628515784" opacity="0.49434362843369306" fill="#afcfff"/><circle cx="310.0223138090327" cy="61.729946862780466" r="1.0255083393889983" opacity="0.518474420783331" fill="#afcfff"/><circle cx="284.69257908160455" cy="131.17261454238212" r="0.907305552674134" opacity="0.40576514466934144" fill="#afcfff"/><circle cx="326.089843216394" cy="132.797845377027" r="0.5245732767389032" opacity="0.5395203745735438" fill="#afcfff"/><circle cx="374.2015931635171" cy="28.167347878295622" r="0.9302615779360113" opacity="0.35799646197724927" fill="#afcfff"/><circle cx="349.9023387208126" cy="165.40703127133057" r="1.0191469317158437" opacity="0.6309297659485273" fill="#afcfff"/><circle cx="162.43222267480203" cy="165.30471342583405" r="0.7136793120129403" opacity="0.6344264009103302" fill="#afcfff"/><circle cx="168.39007493964866" cy="124.28271480010949" r="0.41294878689243864" opacity="0.4643951489796839" fill="#afcfff"/><circle cx="321.95167616100593" cy="77.39057823707843" r="0.6785009999426552" opacity="0.3335048692084406" fill="#afcfff"/><circle cx="117.25258969573889" cy="163.56321205923484" r="0.440176612204023" opacity="0.6589730385499881" fill="#afcfff"/><circle cx="314.89418223728154" cy="53.85246946283265" r="0.5402778467118171" opacity="0.2928002781946214" fill="#afcfff"/><circle cx="265.7067127505814" cy="99.0556898401378" r="0.2767004320289476" opacity="0.44842797349599567" fill="#afcfff"/><circle cx="291.7129103987072" cy="54.858773840991205" r="0.4427720102913547" opacity="0.30467296792411847" fill="#afcfff"/><circle cx="163.9289254946303" cy="82.34059192256099" r="0.8263805789763017" opacity="0.3408979346421072" fill="#afcfff"/><path transform="translate(103 83) scale(0.76)" fill="#ffe695" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(289 128) scale(0.65)" fill="#c9eaff" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(255 37) scale(0.44)" fill="#c9eaff" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(68 154) scale(0.45)" fill="#c9eaff" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(325 54) scale(0.41)" fill="#ffe695" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(122 139) scale(0.33)" fill="#c9eaff" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(301 88) scale(0.27)" fill="#ffe695" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/><path transform="translate(51 52) scale(0.29)" fill="#c9eaff" d="M0 -13 Q1 -1 10 0 Q1 1 0 13 Q-1 1 -10 0 Q-1 -1 0 -13"/>
<image x="127" y="16" width="136" height="136" style="mix-blend-mode:screen" xlink:href="/thanks/gift0.webp"/>
<text x="195" y="199" font-size="30" text-anchor="middle" font-weight="900" fill="#fff" letter-spacing="-1.75" >약속드린 선물 <tspan fill="#ffdc61">2가지</tspan></text>
<text x="195" y="229" font-size="14" text-anchor="middle" font-weight="500" fill="#c3d5ff" letter-spacing="-0.65" >돈작가 무료특강 후기를 남겨주셔서 감사해요.</text>

<g transform="translate(18 267)">
<g clip-path="url(#ticket)">
<rect width="354" height="155" fill="url(#paper)"/>
<rect width="100" height="155" fill="url(#stub)"/>
<path d="M-12 33Q20 2 100 19M-9 44Q31 1 100 26M-10 135Q57 159 100 108M-10 139Q64 163 100 115" fill="none" stroke="#89bcff" stroke-opacity=".17" stroke-width=".65"/>
<image x="4" y="18" width="92" height="92" style="mix-blend-mode:screen" xlink:href="/thanks/gift1.webp"/>
<text x="50" y="129" font-size="10.8" text-anchor="middle" font-weight="700" fill="#bfd9ff" letter-spacing="1.5" >GIFT 01</text>
<path d="M100 9V146" stroke="#b0c5ed" stroke-width="1.5" stroke-dasharray="3 4"/>
</g>
<text x="118" y="30" font-size="13" text-anchor="start" font-weight="700" fill="#2359d7" letter-spacing="-0.6" >돈작가 사진 생성기</text>
<text x="118" y="57" font-size="20.5" text-anchor="start" font-weight="800" fill="#0a1732" letter-spacing="-1" >1년 이용권</text>
<path d="M118 74H336" stroke="#d4deee"/>
<text x="118" y="100" font-size="12" text-anchor="start" font-weight="500" fill="#556483" letter-spacing="-0.6" >사용 코드</text>
<text x="118" y="128" font-size="19" text-anchor="start" font-weight="700" fill="#121e38" letter-spacing="0.3" id="value0">${esc(code)}</text>
<g class="tap copy" data-id="0" role="button" tabindex="0" aria-label="1년 이용권 사용 코드 복사" transform="translate(262 89)">
<rect class="surface" width="77" height="48" rx="13" fill="#dce8ff"/>
<g stroke="#174eda" stroke-width="1.65" fill="none" transform="translate(14 16)"><rect x="4" y="4" width="10" height="12" rx="2"/><path d="M10 2Q10 0 8 0H2Q0 0 0 2V10Q0 12 2 12"/></g>
<text x="48" y="29" font-size="14" text-anchor="middle" font-weight="700" fill="#174eda" letter-spacing="-0.6" >복사</text>
</g></g>
<g transform="translate(18 436)">
<g clip-path="url(#ticket)">
<rect width="354" height="155" fill="url(#paper)"/>
<rect width="100" height="155" fill="url(#stub)"/>
<path d="M-12 33Q20 2 100 19M-9 44Q31 1 100 26M-10 135Q57 159 100 108M-10 139Q64 163 100 115" fill="none" stroke="#89bcff" stroke-opacity=".17" stroke-width=".65"/>
<image x="4" y="18" width="92" height="92" style="mix-blend-mode:screen" xlink:href="/thanks/gift2.webp"/>
<text x="50" y="129" font-size="10.8" text-anchor="middle" font-weight="700" fill="#bfd9ff" letter-spacing="1.5" >GIFT 02</text>
<path d="M100 9V146" stroke="#b0c5ed" stroke-width="1.5" stroke-dasharray="3 4"/>
</g>
<text x="118" y="30" font-size="13" text-anchor="start" font-weight="700" fill="#2359d7" letter-spacing="-0.6" >전자책</text>
<text x="118" y="57" font-size="20.5" text-anchor="start" font-weight="800" fill="#0a1732" letter-spacing="-1" >AI 사진 수익화 교과서</text>
<path d="M118 74H336" stroke="#d4deee"/>
<text x="118" y="100" font-size="12" text-anchor="start" font-weight="500" fill="#556483" letter-spacing="-0.6" >쿠폰 코드</text>
<text x="118" y="128" font-size="19" text-anchor="start" font-weight="700" fill="#121e38" letter-spacing="-0.45" id="value1">${esc(coupon)}</text>
<g class="tap copy" data-id="1" role="button" tabindex="0" aria-label="AI 사진 수익화 교과서 쿠폰 코드 복사" transform="translate(262 89)">
<rect class="surface" width="77" height="48" rx="13" fill="#dce8ff"/>
<g stroke="#174eda" stroke-width="1.65" fill="none" transform="translate(14 16)"><rect x="4" y="4" width="10" height="12" rx="2"/><path d="M10 2Q10 0 8 0H2Q0 0 0 2V10Q0 12 2 12"/></g>
<text x="48" y="29" font-size="14" text-anchor="middle" font-weight="700" fill="#174eda" letter-spacing="-0.6" >복사</text>
</g></g>
<g class="tap" id="openapp" role="link" tabindex="0" aria-label="돈작가 사진 생성기 바로가기" transform="translate(18 622)">
<rect class="surface" width="354" height="58" rx="17" fill="#2a62f0"/>
<text x="164" y="36" font-size="17" text-anchor="middle" font-weight="800" fill="#fff" letter-spacing="-0.8" >돈작가 사진 생성기 바로가기</text>
<path d="M277 29h16m-7-7 7 7-7 7" stroke="#fff" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<g class="tap" id="redeem" role="link" tabindex="0" aria-label="전자책 쿠폰 입력하러 가기" transform="translate(18 694)">
<rect class="surface" width="354" height="58" rx="17" fill="url(#gold)"/>
<text x="164" y="36" font-size="17" text-anchor="middle" font-weight="800" fill="#172039" letter-spacing="-0.8" >전자책 쿠폰 입력하러 가기</text>
<path d="M269 29h16m-7-7 7 7-7 7" stroke="#172039" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<text x="195" y="778" font-size="12.5" text-anchor="middle" font-weight="400" fill="#a0b2d9" letter-spacing="-0.6" >쿠폰 코드를 복사한 뒤 입력 페이지에 붙여넣어 주세요.</text>
</svg></main>
<output aria-live="polite"></output>
<script>
const statusBox=document.querySelector('output');
let timer;
function say(message){
 clearTimeout(timer);statusBox.textContent=message;
 timer=setTimeout(()=>statusBox.textContent='',2300);
}
function fallback(value){
 const input=document.createElement('textarea');
 input.value=value;input.readOnly=true;input.style.cssText='position:fixed;top:0;left:0;opacity:0;font-size:16px';
 document.body.append(input);
 try { input.focus();input.select();input.setSelectionRange(0,value.length);return document.execCommand('copy'); }
 catch{return false}finally{input.remove()}
}
document.querySelectorAll('.copy').forEach(btn=>btn.addEventListener('click',async()=>{
 const value=document.getElementById('value'+btn.dataset.id).textContent.trim();
 try {await navigator.clipboard.writeText(value)}
 catch{if(!fallback(value)){say('코드를 길게 눌러 직접 복사해 주세요.');return}}
 btn.classList.add('done');
 const label=btn.querySelector('text');label.textContent='완료';
 say(btn.dataset.id==='0'?'사진 생성기 사용 코드를 복사했어요.':'전자책 쿠폰 코드를 복사했어요.');
 setTimeout(()=>{btn.classList.remove('done');label.textContent='복사'},2000)
}));
document.querySelector('#redeem').addEventListener('click',()=>{
 if(couponURL)location.assign(couponURL);
 else say('디자인 미리보기 · 쿠폰 입력 링크 연결 전입니다.');
});
document.querySelector('#openapp').addEventListener('click',()=>location.assign(appExternalURL||appURL));
document.querySelectorAll('.tap').forEach(el=>el.addEventListener('keydown',e=>{
 if(e.key==='Enter'||e.key===' '){e.preventDefault();el.dispatchEvent(new MouseEvent('click'))}
}));
</script></body></html>`;
}
