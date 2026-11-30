import { cookies } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { LuArrowUpRight, LuMail, LuMapPin, LuPhone } from "react-icons/lu";
import CellarHero, { type CellarHeroCopy, type CellarHeroWine } from "@/components/CellarHero";
import { LANGUAGE_COOKIE, defaultLanguage, isLanguageCode, languageLocales, translations } from "@/lib/i18n";
import { client } from "@/sanity/lib/client";
import { vinhosPorIdioma } from "@/sanity/lib/queries";
import type { Vinho } from "@/types/vinho";
import { fetchMenu } from "@/lib/menu";
import { slugify } from "@/lib/slug";
import { restaurant } from "@/lib/restaurant";
import { designCopy } from "@/lib/design-copy";
import type { Categoria } from "@/types/menu";

const homeCopy = {
  pt: { kitchenLabel: "A COZINHA", kitchenTitle: "Do mar à mesa,", kitchenAccent: "com tempo e tradição.", dishes: "pratos", spaceLabel: "O ESPAÇO", kitchen: "A cozinha", cellar: "A garrafeira", reserveLabel: "RESERVAS", reserveTitle: "Reserve a sua mesa.", reserveAccent: "Esperamos por si.", reserveText: "Ligue-nos para reservar ou para esclarecer qualquer dúvida. Também respondemos por email." },
  en: { kitchenLabel: "THE KITCHEN", kitchenTitle: "From sea to table,", kitchenAccent: "with time and tradition.", dishes: "dishes", spaceLabel: "THE SPACE", kitchen: "The kitchen", cellar: "The cellar", reserveLabel: "RESERVATIONS", reserveTitle: "Book your table.", reserveAccent: "We look forward to seeing you.", reserveText: "Call us to book or with any question. We also reply by email." },
  fr: { kitchenLabel: "LA CUISINE", kitchenTitle: "De la mer à la table,", kitchenAccent: "avec temps et tradition.", dishes: "plats", spaceLabel: "LE LIEU", kitchen: "La cuisine", cellar: "La cave", reserveLabel: "RÉSERVATIONS", reserveTitle: "Réservez votre table.", reserveAccent: "Nous vous attendons.", reserveText: "Appelez-nous pour réserver ou pour toute question. Nous répondons aussi par email." },
  es: { kitchenLabel: "LA COCINA", kitchenTitle: "Del mar a la mesa,", kitchenAccent: "con tiempo y tradición.", dishes: "platos", spaceLabel: "EL ESPACIO", kitchen: "La cocina", cellar: "La bodega", reserveLabel: "RESERVAS", reserveTitle: "Reserve su mesa.", reserveAccent: "Le esperamos.", reserveText: "Llámenos para reservar o para cualquier duda. También respondemos por email." },
};

const dishesOf = (cat: Categoria) => [
  ...(cat.pratosSemSubcategoria || []),
  ...(cat.subcategorias || []).flatMap((sub) => sub.pratos || []),
];

const cellarCopy = {
  pt: { welcomeLabel: "RESTAURANTE · OVAR", welcome: "Bem-vindo", welcomeAccent: "ao Oxalá.", enter: "Entre na garrafeira", pickHint: "Clique numa garrafa iluminada para a conhecer", close: "Fechar", title: "A nossa garrafeira.", accent: "O seu próximo brinde.", discover: "Entre na garrafeira", walkHint: "Faça scroll para entrar na garrafeira", label: "O VINHO TEM O SEU LUGAR", heading: "Antes do primeiro copo,", headingAccent: "a descoberta.", story: "A garrafeira faz parte da experiência do Oxalá. Entre garrafas e conversas, há sempre uma escolha para acompanhar o que chega à mesa.", invitation: "Consulte a carta, descubra as referências e encontre o vinho para o seu momento.", photo: "Garrafas na garrafeira do Restaurante Oxalá", outroTitle: "Cada garrafa,", outroAccent: "uma história à mesa.", outroText: "Explore a carta e encontre o vinho certo para o seu momento.", pairing: "E para acompanhar?" },
  en: { welcomeLabel: "RESTAURANT · OVAR", welcome: "Welcome", welcomeAccent: "to Oxalá.", enter: "Step into the cellar", pickHint: "Click a lit bottle to discover it", close: "Close", title: "Our wine cellar.", accent: "Your next toast.", discover: "Step inside the cellar", walkHint: "Scroll to step inside the cellar", label: "A PLACE FOR WINE", heading: "Before the first glass,", headingAccent: "a discovery.", story: "The cellar is part of the Oxalá experience. Among bottles and conversations, there is a choice to accompany whatever comes to the table.", invitation: "Browse the list, discover the wines and find a bottle for your occasion.", photo: "Bottles in the wine cellar at Restaurante Oxalá", outroTitle: "Every bottle,", outroAccent: "a story at the table.", outroText: "Explore the list and find the right wine for your occasion.", pairing: "And to go with it?" },
  fr: { welcomeLabel: "RESTAURANT · OVAR", welcome: "Bienvenue", welcomeAccent: "chez Oxalá.", enter: "Entrez dans la cave", pickHint: "Cliquez sur une bouteille éclairée pour la découvrir", close: "Fermer", title: "Notre cave.", accent: "Votre prochain toast.", discover: "Entrez dans la cave", walkHint: "Faites défiler pour entrer dans la cave", label: "UNE PLACE POUR LE VIN", heading: "Avant le premier verre,", headingAccent: "la découverte.", story: "La cave fait partie de l’expérience Oxalá. Entre bouteilles et conversations, un vin accompagne ce qui arrive à table.", invitation: "Parcourez la carte et trouvez le vin qui accompagnera votre moment.", photo: "Bouteilles dans la cave du Restaurante Oxalá", outroTitle: "Chaque bouteille,", outroAccent: "une histoire à table.", outroText: "Parcourez la carte et trouvez le vin idéal pour votre moment.", pairing: "Et pour accompagner ?" },
  es: { welcomeLabel: "RESTAURANTE · OVAR", welcome: "Bienvenido", welcomeAccent: "a Oxalá.", enter: "Entre en la bodega", pickHint: "Haga clic en una botella iluminada para conocerla", close: "Cerrar", title: "Nuestra bodega.", accent: "Su próximo brindis.", discover: "Entre en la bodega", walkHint: "Desplácese para entrar en la bodega", label: "UN LUGAR PARA EL VINO", heading: "Antes de la primera copa,", headingAccent: "el descubrimiento.", story: "La bodega forma parte de la experiencia Oxalá. Entre botellas y conversaciones, hay una elección para acompañar lo que llega a la mesa.", invitation: "Consulte la carta y encuentre el vino para su momento.", photo: "Botellas en la bodega del Restaurante Oxalá", outroTitle: "Cada botella,", outroAccent: "una historia en la mesa.", outroText: "Explore la carta y encuentre el vino adecuado para su momento.", pairing: "¿Y para acompañar?" },
};

export default async function Home() {
  const cookieLang = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  const language = isLanguageCode(cookieLang) ? cookieLang : defaultLanguage;
  const copy = cellarCopy[language];
  const t = translations[language];
  // Os vinhos da carta aparecem nos nichos do túnel; sem Sanity o túnel fica só com garrafas.
  const vinhos = await client.fetch<Vinho[]>(vinhosPorIdioma, { language }).catch(() => [] as Vinho[]);
  const money = new Intl.NumberFormat(languageLocales[language], { style: "currency", currency: "EUR" });
  const wines: CellarHeroWine[] = vinhos.map((vinho) => ({
    id: vinho._id,
    name: vinho.nome,
    imageUrl: vinho.imagemUrl,
    regiao: vinho.regiao,
    tipo: vinho.tipo,
    ano: vinho.ano,
    preco: typeof vinho.preco === "number" ? money.format(vinho.preco) : undefined,
  }));
  const heroCopy: CellarHeroCopy = { ...copy, cta: t.home.ctaWines };
  const home = homeCopy[language];
  const design = designCopy[language];
  const categorias = await fetchMenu(language).catch(() => [] as Categoria[]);
  const courses = categorias
    .map((cat) => ({ cat, dishes: dishesOf(cat) }))
    .filter(({ dishes }) => dishes.length > 0);
  const gallery = [
    { src: "/images/oxala/cozinha.jpg", caption: home.kitchen },
    { src: "/images/oxala/garrafeira.jpg", caption: home.cellar },
    { src: "/images/oxala/ambiente.jpg", caption: design.galleryAmbience },
  ];
  return (
    <>
      <CellarHero wines={wines} copy={heroCopy} />
      <section id="garrafeira" className="cellar-story" aria-labelledby="cellar-story-title">
        <div className="site-width cellar-story-inner">
          <div className="cellar-story-heading">
            <p className="eyebrow"><span>01</span> / {copy.label}</p>
            <h2 id="cellar-story-title">{copy.heading}<em>{copy.headingAccent}</em></h2>
          </div>
          <div className="cellar-story-copy"><span className="cellar-story-symbol" aria-hidden="true">✳</span><p>{copy.story}</p></div>
        </div>
      </section>

      <section className="home-section home-kitchen" aria-labelledby="kitchen-title">
        <div className="site-width home-kitchen-inner">
          <div className="home-section-heading">
            <p className="eyebrow"><span>02</span> / {home.kitchenLabel}</p>
            <h2 id="kitchen-title">{home.kitchenTitle}<em>{home.kitchenAccent}</em></h2>
            <p>{design.menuDescription}</p>
            <Link href="/ementa" className="pill-link">
              <span>{t.home.ctaMenu}</span>
              <span className="pill-link-icon"><LuArrowUpRight aria-hidden /></span>
            </Link>
          </div>
          {courses.length > 0 && (
            <ol className="course-list">
              {courses.map(({ cat, dishes }, index) => (
                <li key={cat._id}>
                  <Link href={`/ementa#${cat.slugBase || slugify(cat.nome) || cat._id}`}>
                    <span className="course-number">{String(index + 1).padStart(2, "0")}</span>
                    <span className="course-copy">
                      <span className="course-name">{cat.nome}</span>
                      <span className="course-preview">{dishes.slice(0, 3).map((dish) => dish.nome).join(" · ")}</span>
                    </span>
                    <span className="course-count">{dishes.length} {home.dishes}</span>
                    <LuArrowUpRight aria-hidden className="course-arrow" />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>

      <section className="home-section home-gallery" aria-labelledby="gallery-title">
        <div className="site-width">
          <div className="home-gallery-heading">
            <div>
              <p className="eyebrow"><span>03</span> / {home.spaceLabel}</p>
              <h2 id="gallery-title">{design.galleryTitle}</h2>
            </div>
            <a href={restaurant.instagram} target="_blank" rel="noreferrer" className="text-link">
              {design.galleryLink}<LuArrowUpRight aria-hidden />
            </a>
          </div>
          <div className="home-gallery-grid">
            {gallery.map((photo) => (
              <figure key={photo.src}>
                <div className="home-gallery-photo">
                  <Image src={photo.src} alt={photo.caption} fill sizes="(max-width: 760px) 100vw, 33vw" />
                </div>
                <figcaption>{photo.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="home-section home-reserve" aria-labelledby="reserve-title">
        <div className="site-width home-reserve-card">
          <div className="home-reserve-copy">
            <p className="eyebrow"><span>04</span> / {home.reserveLabel}</p>
            <h2 id="reserve-title">{home.reserveTitle}<em>{home.reserveAccent}</em></h2>
            <p>{home.reserveText}</p>
          </div>
          <div className="home-reserve-actions">
            {restaurant.phones.map((phone, index) => (
              <a key={phone.href} href={phone.href} className={index === 0 ? "pill-link is-gold" : "pill-link"}>
                <span><LuPhone aria-hidden />{phone.label}</span>
                <span className="pill-link-icon"><LuArrowUpRight aria-hidden /></span>
              </a>
            ))}
            <a href={`mailto:${restaurant.email}`} className="home-reserve-line"><LuMail aria-hidden />{restaurant.email}</a>
            <a href={restaurant.directions} target="_blank" rel="noreferrer" className="home-reserve-line">
              <LuMapPin aria-hidden />{t.home.visitLine1}, {t.home.visitLine2}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
