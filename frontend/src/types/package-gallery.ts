export type PackageGalleryImage = {
  id: string;
  package_id: string;
  position: number;
  alt_text: string;
  width: number;
  height: number;
  size_bytes: number;
  created_at: string;
  updated_at: string;
};

export type PackageGallery = {
  items: PackageGalleryImage[];
  max_images: number;
};

export type GalleryImageUpdate = {
  alt_text: string;
};

export type GalleryReorder = {
  image_ids: string[];
};
export type PublicGalleryImage = Pick<
  PackageGalleryImage,
  "id" | "position" | "alt_text" | "width" | "height"
>;

export type PublicGallery = {
  items: PublicGalleryImage[];
};

export type GalleryDisplayImage =
  PublicGalleryImage & {
    src: string;
  };