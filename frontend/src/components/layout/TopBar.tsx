import Image from "next/image";
import Link from "next/link";
import {
  Phone,
  Mail,
  MapPin,
  MessageCircle,
  UserRound,
} from "lucide-react";

import Container from "@/components/ui/Container";
import { siteConfig } from "@/config/site";

export default function TopBar() {
  return (
    <div className="border-b border-border bg-white">
      <Container className="flex min-h-20 items-center justify-between gap-6 py-3 ">

        {/* Company logo */}
        <Link
          href="/"
          aria-label="Aspiration Asia homepage"
          className="shrink-0"
        >
          <Image
            src="/images/brand/logo.png"
            alt="Aspiration Asia"
            width={180}
            height={60}
            className="h-12 w-auto object-contain lg:h-14"
          />
        </Link>

        {/* Desktop contact information */}
        <div className="hidden items-center divide-x divide-border lg:flex">

          {/* Combined phone and WhatsApp */}
          <div className="flex items-center gap-3 px-4">
            <Phone
              size={20}
              className="shrink-0 text-primary"
              aria-hidden="true"
            />

            <div>
              <p className="whitespace-nowrap text-xs font-semibold">
                {siteConfig.contact.phone.display}
              </p>

              <div className="mt-1 flex items-center gap-2 text-xs">
                <a
                  href={siteConfig.contact.phone.href}
                  className="text-muted transition-colors hover:text-primary"
                >
                  Call
                </a>

                <span className="text-muted">/</span>

                <a
                  href={siteConfig.contact.whatsapp.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-success transition-colors hover:underline"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          </div>

          {/* Email */}
          <a
            href={`mailto:${siteConfig.contact.email.reservations}`}
            className="flex items-center gap-3 px-4 transition-colors hover:text-secondary"
          >
            <Mail
              size={20}
              className="shrink-0 text-primary"
              aria-hidden="true"
            />

            <div>
              <p className="whitespace-nowrap text-xs font-semibold">
                {siteConfig.contact.email.reservations}
              </p>

              <p className="mt-1 text-xs text-muted">
                Email us
              </p>
            </div>
          </a>

          {/* Office location */}
          <div className="flex items-center gap-3 px-4">
            <MapPin
              size={20}
              className="shrink-0 text-primary"
              aria-hidden="true"
            />

            <div>
              <p className="whitespace-nowrap text-xs font-semibold">
                Bhaktapur, Nepal
              </p>

              <p className="mt-1 text-xs text-muted">
                Head office
              </p>
            </div>
          </div>
          <Link href="/account" className="flex items-center gap-2 pl-4 text-xs font-semibold text-primary hover:underline">
            <UserRound size={20} aria-hidden="true" />
            My account
          </Link>
        </div>

        {/* Mobile contact shortcuts */}
        <div className="flex items-center gap-2 lg:hidden">
          <Link href="/account" aria-label="My account" className="flex size-10 items-center justify-center rounded-full bg-surface text-primary">
            <UserRound size={19} aria-hidden="true" />
          </Link>
          <a
            href={siteConfig.contact.phone.href}
            aria-label="Call Aspiration Asia"
            className="flex size-11 items-center justify-center rounded-full bg-surface text-primary"
          >
            <Phone size={19} aria-hidden="true" />
          </a>

          <a
            href={siteConfig.contact.whatsapp.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Contact us on WhatsApp"
            className="flex size-11 items-center justify-center rounded-full bg-green-50 text-success"
          >
            <MessageCircle size={22} aria-hidden="true" />
          </a>
        </div>

      </Container>
    </div>
  );
}