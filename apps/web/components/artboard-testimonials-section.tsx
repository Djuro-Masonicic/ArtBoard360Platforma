"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";
import { UserRound } from "lucide-react";

import { artStudioTestimonials } from "@/lib/artstudio-testimonials";

export function ArtBoardTestimonialsSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    if (typeof IntersectionObserver === "undefined") {
      section.classList.add("artboard-testimonials--visible");
      return;
    }

    const pauseObserver = new IntersectionObserver(
      ([entry]) => section.classList.toggle("artboard-testimonials--paused", !entry?.isIntersecting),
      { rootMargin: "240px 0px" },
    );
    const revealObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        section.classList.add("artboard-testimonials--visible");
        revealObserver.disconnect();
      },
      { threshold: 0.1 },
    );

    pauseObserver.observe(section);
    revealObserver.observe(section);
    return () => {
      pauseObserver.disconnect();
      revealObserver.disconnect();
    };
  }, []);

  function scroll(direction: -1 | 1) {
    const rail = railRef.current;
    if (!rail) return;

    const card = rail.querySelector<HTMLElement>("figure");
    const gap = Number.parseFloat(window.getComputedStyle(rail).columnGap) || 20;
    const step = card ? card.offsetWidth + gap : rail.clientWidth;
    const max = rail.scrollWidth - rail.clientWidth;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";

    if (direction > 0 && rail.scrollLeft >= max - 4) rail.scrollTo({ left: 0, behavior });
    else if (direction < 0 && rail.scrollLeft <= 4) rail.scrollTo({ left: max, behavior });
    else rail.scrollBy({ left: direction * step, behavior });
  }

  return (
    <section ref={sectionRef} className="artboard-testimonials" id="utisci" aria-labelledby="artboard-testimonials-title">
      <header className="artboard-testimonials__header">
        <p
          className="artboard-testimonials__eyebrow"
          data-testimonials-reveal
          style={{ "--testimonials-delay": "140ms" } as CSSProperties}
        >Utisci</p>
        <h2
          className="artboard-testimonials__title"
          id="artboard-testimonials-title"
          data-testimonials-reveal
          style={{ "--testimonials-delay": "280ms" } as CSSProperties}
        >
          <span className="artboard-testimonials__title-line">Klijenti, umjetnici i saradnici.</span>
          <span className="artboard-testimonials__title-gradient">Njihova iskustva sa nama.</span>
        </h2>
      </header>

      <div className="artboard-testimonials__stage">
        <div className="artboard-testimonials__rail-wrap">
          <button className="artboard-testimonials__previous" type="button" aria-label="Prethodni utisci" onClick={() => scroll(-1)}>
            <span aria-hidden="true">‹</span>
          </button>
          <button className="artboard-testimonials__next" type="button" aria-label="Sljedeći utisci" onClick={() => scroll(1)}>
            <span aria-hidden="true">›</span>
          </button>
          <div className="artboard-testimonials__rail" data-testi="" ref={railRef}>
            {artStudioTestimonials.map((testimonial, index) => (
              <figure className="artboard-testimonials__card" data-testi-card="" data-tone={index % 3} key={testimonial.author}>
                <span className="artboard-testimonials__quote" aria-hidden="true">“</span>
                <blockquote>{testimonial.content}</blockquote>
                <figcaption>
                  <span className="artboard-testimonials__avatar" aria-hidden="true"><UserRound size={22} strokeWidth={1.8} /></span>
                  <span className="artboard-testimonials__identity">
                    <strong>{testimonial.author}</strong>
                    <span>{testimonial.company}</span>
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
