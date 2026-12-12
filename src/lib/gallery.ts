// Emily's cakes for the gallery. Photos live in public/gallery and were taken
// from her Instagram (@_cakes_by_emily_); swap in her original high-resolution
// photos with the same file names when she has them.

export type GalleryCategory = "Buttercream" | "Florals" | "Drip" | "Fondant" | "Treats";

export interface GalleryItem {
  file: string;
  title: string;
  category: GalleryCategory;
  alt: string;
}

export const GALLERY_CATEGORIES: GalleryCategory[] = ["Buttercream", "Florals", "Drip", "Fondant", "Treats"];

export const GALLERY: GalleryItem[] = [
  { file: "naked-berries", title: "Naked with berries and blooms", category: "Florals", alt: "Naked layer cake with fresh strawberries, roses and a gold Happy Birthday topper" },
  { file: "painted-pink", title: "Painted petals and wafer paper", category: "Buttercream", alt: "Tall buttercream cake with painted pink petals and wafer paper sails" },
  { file: "thirty-gold", title: "Black and gold drip", category: "Drip", alt: "Black and gold drip cake for a 30th" },
  { file: "stars-one", title: "Stars and moon first birthday", category: "Fondant", alt: "First birthday cake with fondant moon, stars and teddy figurines" },
  { file: "wildflower", title: "Wildflower buttercream", category: "Buttercream", alt: "Buttercream cake hand-painted with wildflowers and gold flakes" },
  { file: "emer-sail", title: "Chocolate sail with name", category: "Buttercream", alt: "Buttercream cake with a chocolate sail and a name topper" },
  { file: "baptism", title: "Baptism with roses and gold", category: "Florals", alt: "Baptism cake with roses and a gold cross" },
  { file: "spheres-24", title: "Spheres and gold ridge", category: "Buttercream", alt: "Buttercream cake with spheres and a gold ridge for a 24th" },
  { file: "dried-sail", title: "Dried flowers and sail", category: "Florals", alt: "Cake decorated with dried flowers and a sail" },
  { file: "oh-baby", title: "Oh Baby pastel florals", category: "Buttercream", alt: "Oh Baby cake with pastel buttercream flowers" },
  { file: "karlie-geo", title: "Geometric with fresh flowers", category: "Fondant", alt: "Geometric fondant cake with fresh flowers" },
  { file: "lemon-50", title: "Lemon tiles 50th", category: "Buttercream", alt: "Lemon-themed buttercream cake for a 50th" },
  { file: "teddy-stars", title: "Teddy and stars", category: "Fondant", alt: "Teddy and stars first birthday cake" },
  { file: "music-18", title: "Music-themed 18th", category: "Fondant", alt: "Music-themed fondant cake for an 18th" },
  { file: "palm-elephant", title: "Jungle with elephant", category: "Fondant", alt: "Jungle cake with palm leaves and a fondant elephant" },
  { file: "teapot", title: "Sculpted teapot", category: "Fondant", alt: "Cake sculpted as a teapot" },
  { file: "white-roses", title: "White roses box", category: "Florals", alt: "White cake topped with white roses" },
  { file: "smash-heart", title: "Smash heart proposal", category: "Treats", alt: "Pink chocolate smash heart reading Will you be our flower girl" },
  { file: "brownies", title: "Loaded brownie box", category: "Treats", alt: "Box of loaded brownies with M&Ms, Oreos and caramel" },
  { file: "wedding-cookies", title: "Mr and Mrs monogram cookies", category: "Treats", alt: "Heart-shaped Mr and Mrs monogram cookies" },
  { file: "teacher-cookies", title: "Teacher gift cookies", category: "Treats", alt: "Teacher gift cookies with apples and candy canes" },
];

export const galleryPhoto = (file: string) => `/gallery/${file}.jpg`;

/** Default photos for each class until Emily adds her own class photos. */
const CLASS_PHOTOS: Record<string, string> = {
  "class-florals": "painted-pink",
  "class-drip": "thirty-gold",
  "class-kids": "teddy-stars",
};

export function classPhoto(classTypeId: string, name = ""): string {
  const n = name.toLowerCase();
  const file = CLASS_PHOTOS[classTypeId] ?? (n.includes("drip") ? "thirty-gold" : n.includes("kid") ? "teddy-stars" : "painted-pink");
  return galleryPhoto(file);
}
