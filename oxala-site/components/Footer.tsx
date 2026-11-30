"use client";

import Link from "next/link";
import { LuArrowUpRight, LuMapPin, LuPhone, LuMail } from "react-icons/lu";
import { SiFacebook, SiInstagram } from "react-icons/si";
import { useLanguage } from "@/contexts/LanguageContext";
import { restaurant } from "@/lib/restaurant";
import { designCopy } from "@/lib/design-copy";

export default function Footer() {
  const { language, translations: t } = useLanguage();
  const copy = designCopy[language];
  return (
    <footer id="visitar" className="site-footer">
      <div className="site-width footer-main">
        <Link href="/" className="wordmark">
          <span>OXALÁ</span>
          <small>RESTAURANTE · OVAR</small>
        </Link>
        <p>{t.footer.description}</p>
        <div className="footer-socials">
          <a href={restaurant.instagram} target="_blank" rel="noreferrer">
            <SiInstagram aria-hidden />
            Instagram
            <LuArrowUpRight aria-hidden />
          </a>
          <a href={restaurant.facebook} target="_blank" rel="noreferrer">
            <SiFacebook aria-hidden />
            Facebook
            <LuArrowUpRight aria-hidden />
          </a>
        </div>
      </div>
      <div className="site-width footer-contacts">
        <div className="footer-contact">
          <LuMapPin aria-hidden />
          <div>
            <h2 className="eyebrow">OVAR, PORTUGAL</h2>
            <address>{t.home.visitLine1}<br />{t.home.visitLine2}</address>
            <a href={restaurant.directions} target="_blank" rel="noreferrer" className="text-link">
              {copy.visitLink}<LuArrowUpRight aria-hidden />
            </a>
          </div>
        </div>
        <div className="footer-contact">
          <LuPhone aria-hidden />
          <div>
            <h2 className="eyebrow">{t.home.reservationsTitle}</h2>
            {restaurant.phones.map(phone => <a className="footer-contact-value" key={phone.href} href={phone.href}>{phone.label}</a>)}
          </div>
        </div>
        <div className="footer-contact">
          <LuMail aria-hidden />
          <div>
            <h2 className="eyebrow">{copy.emailLabel}</h2>
            <a className="footer-contact-value" href={`mailto:${restaurant.email}`}>{restaurant.email}</a>
          </div>
        </div>
      </div>
      <div className="site-width footer-bottom">
        <p>
          © {new Date().getFullYear()} Restaurante Oxalá. {t.footer.rights}
        </p>
        <nav aria-label={t.footer.tagline}>
          <Link href="/">{t.nav.home}</Link>
          <Link href="/ementa">{t.nav.menu}</Link>
          <Link href="/vinhos">{t.nav.wines}</Link>
        </nav>
      </div>
    </footer>
  );
}
