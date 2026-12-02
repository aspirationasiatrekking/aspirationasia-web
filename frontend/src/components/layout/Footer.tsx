import Link from "next/link";

import {
  Globe,
  Mail,
  MapPin,
  Phone,
} from "lucide-react";

import {
  FaFacebookF,
  FaInstagram,
  FaYoutube,
  FaLinkedinIn,
} from "react-icons/fa6";

import Container from "@/components/ui/Container";
import NewsletterForm from "@/components/layout/NewsletterForm";

import { siteConfig } from "@/config/site";
import { footerLinks } from "@/config/footer";

const socialLinks = [
  {
    name: "Facebook",
    href: siteConfig.social.facebook,
    icon: FaFacebookF,
    color: "text-[#1877F2]",
  },
  {
    name: "Instagram",
    href: siteConfig.social.instagram,
    icon: FaInstagram,
    color: "text-[#E4405F]",
  },
  {
    name: "YouTube",
    href: siteConfig.social.youtube,
    icon: FaYoutube,
    color: "text-[#FF0000]",
  },
  {
    name: "LinkedIn",
    href: siteConfig.social.linkedin,
    icon: FaLinkedinIn,
    color: "text-[#0A66C2]",
  },
];

export default function Footer() {
  return (
    <footer className="mt-auto bg-primary text-white">
      <Container className="py-6 lg:py-7">
        <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1.2fr_0.7fr] xl:gap-10">

          {/* Column 1: Company information */}
          <div>
            <h2 className="mb-3 text-sm font-bold">
              {siteConfig.legalName}
            </h2>

            <address className="flex flex-col gap-2 text-sm not-italic text-white/85">

              <div className="flex items-start gap-2">
                <MapPin
                  size={15}
                  className="mt-0.5 shrink-0"
                  aria-hidden="true"
                />

                <span>
                  {siteConfig.contact.address}
                </span>
              </div>

              <a
                href={siteConfig.contact.phone.href}
                className="flex items-center gap-2 hover:text-white"
              >
                <Phone
                  size={15}
                  className="shrink-0"
                  aria-hidden="true"
                />

                {siteConfig.contact.phone.display}
              </a>

              <a
                href={`mailto:${siteConfig.contact.email.reservations}`}
                className="flex items-center gap-2 hover:text-white"
              >
                <Mail
                  size={15}
                  className="shrink-0"
                  aria-hidden="true"
                />

                <span className="break-all">
                  {siteConfig.contact.email.reservations}
                </span>
              </a>

              <a
                href={siteConfig.url}
                className="flex items-center gap-2 hover:text-white"
              >
                <Globe
                  size={15}
                  className="shrink-0"
                  aria-hidden="true"
                />

                www.aspirationasia.com
              </a>

            </address>
          </div>

          {/* Column 2: Newsletter */}
          <div>
            <h2 className="mb-3 text-sm font-bold">
              Subscribe to Our Newsletter
            </h2>

            <NewsletterForm />
          </div>

          {/* Column 3: Quick links */}
          <nav aria-label="Footer navigation">
            <h2 className="mb-3 text-sm font-bold">
              Quick Links
            </h2>

            <ul className="grid grid-flow-col grid-rows-4 gap-x-4 gap-y-2">
              {footerLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/85 transition-colors hover:text-white hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Column 4: Social media */}
          <div>
            <h2 className="mb-3 text-sm font-bold">
              Follow Us
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {socialLinks.map((social) => {
                const Icon = social.icon;

                if (!social.href) {
                  return (
                    <span
                      key={social.name}
                      title={`${social.name} — coming soon`}
                      className="flex size-8 items-center justify-center rounded-md bg-white/30 text-white/70"
                      aria-label={`${social.name} unavailable`}
                    >
                      <Icon
                        size={18}
                        aria-hidden="true"
                      />
                    </span>
                  );
                }

                return (
                  <a
                    key={social.name}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Follow us on ${social.name}`}
                    className={`flex size-8 items-center justify-center rounded-md bg-white transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${social.color}`}
                  >
                    <Icon
                      size={18}
                      aria-hidden="true"
                    />
                  </a>
                );
              })}
            </div>
          </div>

        </div>
      </Container>
    </footer>
  );
}