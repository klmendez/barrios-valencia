"use client";

import Link from "next/link";
import Image from "next/image";
import { Container } from "@/components/ui/Container";
import { Button } from "@/components/ui/Button";

export function HeroSection() {
  
  return (
    <section data-hero className="relative -mt-20 min-h-[760px] overflow-hidden pt-32 text-[#152A42] sm:min-h-screen">
      {/* Fondo fijo */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 sm:hidden">
          <Image
            src="/brand/juanyluismobile.png"
            alt="Fondo institucional versión móvil"
            fill
            priority
            className="object-cover object-top"
            sizes="100vw"
          />
        </div>
        <div className="absolute inset-0 hidden sm:block">
          <Image
            src="/brand/juanyluis1.png"
            alt="Fondo institucional"
            fill
            priority
            className="object-cover"
            sizes="100vw"
          />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#f5f4f2]/95 via-[#f5f4f2]/75 to-transparent sm:via-[#f5f4f2]/40" />

      <Container className="relative z-40 flex min-h-[calc(100vh-5rem)] max-w-7xl flex-col justify-center gap-8 px-6 pb-20 pt-16 sm:px-10 lg:px-12">
        <div className="max-w-2xl">
          <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-[#8c6f52]">Barrios Valencia · Abogados</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.08] tracking-[-0.045em] sm:text-6xl">La tranquilidad de estar bien acompañado.</h1>
          <p className="mt-6 max-w-md text-base leading-7 text-[#40536a] sm:text-lg">Te acompañamos en asuntos laborales y pensionales, con claridad en cada paso.</p>
        </div>
        <div className="flex flex-wrap justify-start gap-3">
          <Button
            asChild
            className="[--btn-bg:#152A42] [--btn-fg:#F5F4F2] [--btn-hover-bg:#0b1726] [--btn-hover-fg:#F5F4F2]"
          >
            <Link href="/consulta-gratuita">Agenda tu consulta gratuita</Link>
          </Button>

          <Button
            asChild
            className="[--btn-bg:#F5F4F2] [--btn-fg:#152A42] [--btn-hover-bg:#152A42] [--btn-hover-fg:#F5F4F2] [--btn-border:#152A42] sm:[--btn-bg:transparent] sm:[--btn-fg:#152A42] sm:[--btn-hover-fg:#F5F4F2]"
          >
            <Link href="/casos-de-exito">Ver casos de éxito</Link>
          </Button>
        </div>

      </Container>
    </section>
  );
}
