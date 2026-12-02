import Container from "@/components/ui/Container";
import TravelBlog from "@/components/home/TravelBlog";
import InstagramGallery from "@/components/home/InstagramGallery";

export default function TravelInspiration() {
  return (
    <div className="bg-white py-5">
      <Container>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-0">

          {/* Left: Travel blog */}
          <div className="lg:pr-6">
            <TravelBlog />
          </div>

          {/* Right: Instagram gallery */}
          <div className="border-t border-border pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <InstagramGallery />
          </div>

        </div>
      </Container>
    </div>
  );
}