import Container from "@/components/ui/Container";

export default function Home() {
  return (
    <main>
      <section className="bg-primary py-20 text-white">
        <Container>
          <h1 className="text-4xl font-bold md:text-5xl">
            Aspiration Asia
          </h1>

          <p className="mt-4 text-lg text-white/80">
            Explore Beyond Boundaries
          </p>
        </Container>
      </section>

      <section className="bg-surface py-12">
        <Container>
          <h2 className="text-3xl font-bold text-primary">
            Discover Your Next Adventure
          </h2>

          <p className="mt-3 text-muted">
            Explore trekking and expedition experiences.
          </p>

          <button
            type="button"
            className="mt-6 rounded-md bg-primary px-6 py-3 font-medium text-white transition-colors hover:bg-secondary"
          >
            Explore Trips
          </button>
        </Container>
      </section>
    </main>
  );
}