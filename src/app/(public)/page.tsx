import Link from 'next/link';
import HeroAddress from '@/components/HeroAddress';
import EquityDemo from '@/components/EquityDemo';
import Icon from '@/components/Icon';
import { supabaseConfigured } from '@/lib/env';
import { supabaseServer } from '@/lib/supabase/server';
import { kr } from '@/lib/format';
import { getSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';

// AXIOMs eget hero-billede fra den eksisterende side. Hent det og læg det i /public, før lancering.
const HERO_IMAGE = 'https://media.base44.com/images/public/6b081aa499a5da4391e4a471/af26d21d3a47de0a7a77c36e239bd644_generated_image.png';

const FAQ: [string, string][] = [
  ['Hvorfor være medlem, hvis jeg ikke skal sælge?', 'Fordi din bolig er en formue, der ændrer sig hver måned. Medlemskabet giver dig overblik over værdi og friværdi, hjælper dig med at gennemgå lån og forsikring og holder dig opdateret om dit nærområde, uanset om du sælger om to måneder eller om tyve år.'],
  ['Hvad får jeg som medlem?', 'Adgang til din personlige boligprofil, AXIOM AI, dokumentcenter, overblik over boligformue, finansierings- og forsikringsværktøjer, inspiration og adgang til boligrådgivere. Hvilke funktioner der er aktive, fremgår af platformen.'],
  ['Er AXIOM en bank eller et forsikringsselskab?', 'Nej. AXIOM yder ikke selv reguleret finansiel eller forsikringsmæssig rådgivning. Det varetages af autoriserede samarbejdspartnere, og du giver aktivt samtykke, før dine oplysninger deles.'],
  ['Hvor kommer vurderingerne fra?', 'Automatiske vurderinger er estimater med et usikkerhedsinterval. De kan ikke erstatte en vurdering fra en ejendomsmægler. Du kan bestille en personlig vurdering, som vises adskilt fra estimaterne.'],
  ['Kan jeg få salærfrit boligsalg?', 'Muligheden bygges, men betingelserne er ikke endelige. Der gives ingen garanti, før medlemsbetingelserne er juridisk og kommercielt godkendt og offentliggjort.'],
  ['Hvordan behandler I mine data?', 'Dine data er knyttet til dig og din bolig og kan ses, eksporteres og slettes. Dokumenter er private. AI læser kun dokumenter, du selv har givet samtykke til.'],
];

export default async function Home() {
  let price = 'Pris offentliggøres snart';
  let planName = 'AXIOM Medlemskab';
  let interval = '';
  let saleApproved = false;
  if (supabaseConfigured()) {
    try {
      const sb = await supabaseServer();
      const [{ data }, sale] = await Promise.all([
        sb.from('membership_plans').select('name, price_amount, billing_interval').eq('is_active', true).eq('is_public', true).order('sort_order').limit(1),
        getSetting<{ approved: boolean }>('sale.terms', { approved: false }),
      ]);
      if (data?.[0]) { price = kr(data[0].price_amount); planName = data[0].name; interval = data[0].billing_interval === 'year' ? 'år' : 'måned'; }
      saleApproved = sale.approved;
    } catch { /* viser standardtekst */ }
  }
  const video = process.env.NEXT_PUBLIC_HERO_VIDEO_URL;

  return (
    <>
      <section className="hero-video" style={{ padding: 0, backgroundImage: `url(${process.env.NEXT_PUBLIC_HERO_IMAGE_URL ?? HERO_IMAGE})` }}>
        {video && <video autoPlay muted loop playsInline poster={process.env.NEXT_PUBLIC_HERO_POSTER_URL} aria-hidden="true"><source src={video} /></video>}
        <div className="wrap">
          <p className="kicker">Home Wealth Management</p>
          <h1><span>Din bolig.</span><em>Din formue.</em><span>Din fremtid.</span></h1>
          <p className="lede">AXIOM er din personlige boligpartner. Vi hjælper dig med at forstå, optimere og udvikle værdien af din bolig – fra den dag du køber, til den dag du sælger.</p>
          <HeroAddress />
          <div className="hero-actions">
            <Link className="btn light" href="/opret">Bliv medlem</Link>
            <Link className="btn outline-light" href="#medlemsmodel">Se dine medlemsfordele</Link>
          </div>
          <div className="hero-foot">
            <span><i />{interval ? `Medlemskab fra ${price} / ${interval}, inkl. moms` : 'Medlemspris offentliggøres snart'}</span>
            <span>København · Danmark</span>
          </div>
        </div>
      </section>

      <section>
        <div className="wrap">
          <div className="center" style={{ maxWidth: 760, textAlign: 'center' }}>
            <p className="kicker">Introduktion</p>
            <h2>Din bolig er din største formue. Den fortjener mere end ét salg.</h2>
            <p className="lede">De fleste boligejere møder først en professionel, den dag de skal sælge. AXIOM vender det om: vi arbejder for dig hele ejerskabet igennem, med en boligassistent, et økonomisk kontrolcenter og ét sted til alt om din bolig.</p>
          </div>
        </div>
      </section>

      <section className="on-mist" id="medlemsmodel">
        <div className="wrap">
          <div className="center" style={{ maxWidth: 720, textAlign: 'center', marginBottom: 56 }}>
            <p className="kicker">Medlemsmodellen</p>
            <h2>Et fast medlemskab. Værdi hver måned.</h2>
            <p className="lede">Du betaler et fast beløb. Til gengæld får du løbende overblik, rådgivning og værktøjer til at passe på og udvikle din bolig.</p>
          </div>
          <div className="fgrid">
            <div className="fcell"><Icon name="trend" /><h3>Løbende overblik over værdi</h3><p>Estimeret markedsværdi med interval, kilde og dato.</p></div>
            <div className="fcell"><Icon name="spark" /><h3>AXIOM AI</h3><p>En personlig boligassistent, der arbejder ud fra dine egne data.</p></div>
            <div className="fcell"><Icon name="coin" /><h3>Boligformue og friværdi</h3><p>Værdiudvikling siden køb og sammenligning med dit område.</p></div>
            <div className="fcell"><Icon name="bank" /><h3>Finansiering</h3><p>Overblik over lån, scenarier og mulighed for konkurrerende tilbud.</p></div>
            <div className="fcell"><Icon name="shield" /><h3>Forsikring</h3><p>Gennemgang af dækning og pris, med dine policer samlet ét sted.</p></div>
            <div className="fcell"><Icon name="folder" /><h3>Dokumentcenter</h3><p>Skøder, policer og aftaler samlet, privat og søgbart.</p></div>
            <div className="fcell"><Icon name="radar" /><h3>Boligmarkedet</h3><p>Ugentlige rapporter med kilder og datoer, så du kan se, hvad der rører sig.</p></div>
            <div className="fcell"><Icon name="user" /><h3>Boligrådgivere</h3><p>Adgang til professionelle rådgivere, når det kræver et menneske.</p></div>
            <div className="fcell"><Icon name="calendar" /><h3>Når du sælger</h3><p>Medlemsfordele ved salg. Betingelserne er ikke endelige endnu.</p></div>
          </div>
        </div>
      </section>

      <section id="mit-axiom">
        <div className="wrap">
          <div className="center" style={{ maxWidth: 720, textAlign: 'center', marginBottom: 56 }}>
            <p className="kicker">Mit AXIOM</p>
            <h2>Dit personlige overblik</h2>
            <p className="lede">Et samlet dashboard for din bolig, din boligformue og dine næste skridt.</p>
          </div>
          <div className="mock" role="img" aria-label="Eksempel på Mit AXIOM-dashboardet. Viser opbygningen, ikke rigtige tal.">
            <div className="mock-bar">
              <div className="mock-dots"><i /><i /><i /></div>
              <div className="mock-url">axiom / mit-axiom</div>
              <span className="cap">Eksempeldata</span>
            </div>
            <div className="mock-body">
              <div className="mock-side">
                <div className="m-logo">AXIOM</div>
                <div className="mock-item on">Overblik</div>
                <div className="mock-item">Min bolig</div>
                <div className="mock-item">Min boligformue</div>
                <div className="mock-item">AXIOM AI</div>
                <div className="mock-item">Boligmarkedet</div>
                <div className="mock-item">Finansiering</div>
                <div className="mock-item">Forsikring</div>
                <div className="mock-item">Dokumenter</div>
              </div>
              <div className="mock-main">
                <p className="kicker" style={{ marginBottom: 6 }}>Velkommen tilbage</p>
                <h3>Din bolig i overblik</h3>
                <p className="m-sub">Her ser du dine egne tal, så snart du har oprettet din bolig.</p>
                <div className="mock-metrics">
                  <div className="metric"><span>Estimeret værdi</span><b>–</b></div>
                  <div className="metric"><span>Restgæld</span><b>–</b></div>
                  <div className="metric"><span>Friværdi</span><b>–</b></div>
                </div>
                <div className="mock-row">
                  <div className="mock-card"><h4>Værdiudvikling</h4><p>Grafen viser dit estimat over tid, med interval og dato for seneste opdatering.</p></div>
                  <div className="mock-card"><h4>Næste skridt</h4><p>Anbefalinger baseret på dine egne oplysninger vises her.</p></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="on-mist">
        <div className="wrap two-col">
          <div>
            <p className="kicker">Boligformue og værdiudvikling</p>
            <h2>Se, hvad din bolig betyder for din økonomi.</h2>
            <p>Prøv selv. Som medlem bygger overblikket på din egen boligprofil, med værdiudvikling over tid, interval for vurderingen og dato for seneste opdatering.</p>
          </div>
          <EquityDemo />
        </div>
      </section>

      <section>
        <div className="wrap two-col">
          <div>
            <p className="kicker">Bank- og forsikringsoptimering</p>
            <h2>Forstå, hvad du betaler. Find ud af, om det kan gøres bedre.</h2>
          </div>
          <div>
            <p>Registrér dine lån og policer, og se scenarier for renteændringer, afdrag og belåningsgrad. Du kan bede om en gennemgang eller et konkurrerende tilbud.</p>
            <p>Dine oplysninger deles kun med en samarbejdspartner, når du aktivt har givet samtykke. Eventuelle kommercielle interesser fremgår tydeligt.</p>
          </div>
        </div>
      </section>

      <section id="ai" className="on-green">
        <div className="wrap two-col">
          <div>
            <p className="kicker">AXIOM AI</p>
            <h2>En assistent, der kender din bolig. Ikke internettet.</h2>
            <p>Stil spørgsmål om værdi, friværdi, lån, forsikring og renovering. Upload dokumenter, og få dem forklaret.</p>
            <ul className="checks">
              <li>Skelner mellem fakta, estimater og anbefalinger</li>
              <li>Opfinder aldrig tal og foregiver ikke at have data, den ikke har</li>
              <li>Henviser til en rådgiver, når det kræver professionelt ansvar</li>
            </ul>
          </div>
          <div className="chat">
            <div className="chat-head"><span>Eksempel på spørgsmål</span><span>Demo</span></div>
            <div className="bubble q">Hvor meget friværdi har jeg?</div>
            <div className="bubble a">Det kan jeg se, når du har lagt din bolig og din restgæld ind i din profil. Jeg gætter ikke på tal, jeg ikke har.</div>
            <div className="bubble q">Kan jeg spare penge på mit realkreditlån?</div>
            <div className="bubble a">Det afhænger af din rente, bidragssats og løbetid. Registrér dit lån, så regner jeg på scenarier. En rådgiver kan give konkret finansiel rådgivning.</div>
          </div>
        </div>
      </section>

      <section id="living">
        <div className="wrap">
          <div className="center" style={{ maxWidth: 720, textAlign: 'center' }}>
            <p className="kicker">AXIOM Living</p>
            <h2>Inspiration, der også regner på økonomien.</h2>
            <p className="lede">Køkkener, badeværelser, energirenovering, materialer og uderum. Hvor datagrundlaget findes, ser du estimeret pris, mulig værdiforøgelse og energibesparelse, altid med kilde.</p>
            <p><Link className="link-quiet" href="/opret">Bliv medlem for at se inspirationsuniverset</Link></p>
          </div>
        </div>
      </section>

      <section className="on-mist">
        <div className="wrap two-col">
          <div><p className="kicker">Når du en dag sælger</p><h2>Medlemsfordele ved fremtidigt boligsalg.</h2></div>
          <div>
            {saleApproved
              ? <p>Se de gældende betingelser for medlemsfordele ved salg i medlemsbetingelserne.</p>
              : <p>Vi arbejder på en model, hvor medlemskab kan give fordele ved et fremtidigt salg, herunder mulighed for salærfrit salg. Betingelserne er ikke endelige, og der gives ingen garanti, før de er godkendt og offentliggjort.</p>}
            <p>Alle eksterne omkostninger og markedsføringsudgifter vil fremgå tydeligt.</p>
          </div>
        </div>
      </section>

      <section id="pris" className="on-green">
        <div className="wrap two-col">
          <div>
            <p className="kicker">Pris og medlemsbetingelser</p>
            <h2>Ét medlemskab. Én tydelig pris.</h2>
            <p>Prisen er inklusive moms og kan ændres. En ændring gælder fra næste betalingsperiode. Se de aktuelle <Link className="link-quiet" href="/juridisk/medlemsbetingelser">medlemsbetingelser</Link>.</p>
          </div>
          <div className="price-box">
            <p style={{ marginBottom: 6 }}>{planName}</p>
            <div className="amount">{price}{interval && <span> / {interval}</span>}</div>
            <p>Inklusive moms</p>
            <p style={{ marginTop: 22 }}><Link className="btn light" href="/opret">Bliv medlem</Link></p>
          </div>
        </div>
      </section>

      <section id="faq">
        <div className="wrap two-col">
          <div><p className="kicker">Ofte stillede spørgsmål</p><h2>Det, man oftest spørger om.</h2></div>
          <div className="faq">
            {FAQ.map(([q, a]) => (
              <details key={q}><summary>{q}</summary><div className="ans"><p>{a}</p></div></details>
            ))}
          </div>
        </div>
      </section>

      <section className="on-mist">
        <div className="wrap two-col">
          <div><p className="kicker">Kontakt og tilmelding</p><h2>Klar til at komme i gang?</h2></div>
          <div>
            <p>Opret dit medlemskab, eller skriv til os, hvis du vil tale med et menneske først.</p>
            <p><Link className="btn" href="/opret">Bliv medlem</Link> &nbsp; <Link className="btn ghost" href="/kontakt">Kontakt os</Link></p>
          </div>
        </div>
      </section>
    </>
  );
}
