"use client";

import { useState } from "react";
import type { FormEvent } from "react";

export default function NewsletterForm() {
  const [message, setMessage] = useState("");

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setMessage(
      "Newsletter subscriptions are coming soon.",
    );
  }

  return (
    <div>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2"
      >
        <label htmlFor="newsletter-name" className="sr-only">
          Your name
        </label>

        <input
          id="newsletter-name"
          name="name"
          type="text"
          placeholder="Your name"
          autoComplete="name"
          required
          maxLength={100}
          className="w-full rounded-md border border-white/20 bg-white px-3 py-2 text-sm text-primary outline-none placeholder:text-muted focus:ring-2 focus:ring-secondary"
        />

        <label htmlFor="newsletter-email" className="sr-only">
          Your email
        </label>

        <input
          id="newsletter-email"
          name="email"
          type="email"
          placeholder="Your email"
          autoComplete="email"
          required
          maxLength={254}
          className="w-full rounded-md border border-white/20 bg-white px-3 py-2 text-sm text-primary outline-none placeholder:text-muted focus:ring-2 focus:ring-secondary"
        />

        <button
          type="submit"
          className="w-full rounded-md bg-secondary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-secondary/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          Subscribe
        </button>
      </form>

      <p
        role="status"
        className="mt-2 text-xs text-white/80"
      >
        {message}
      </p>
    </div>
  );
}