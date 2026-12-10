// Datos fijos del sitio. Las tarifas se leen en vivo desde Supabase;
// "destinations" aporta fotos/textos y sirve de respaldo si falla la conexión.
const img = (f) => `${import.meta.env.BASE_URL}images/${f}`;

export const SITE_CONFIG = {
  businessName: "Tu Próxima Aventura",
  // REEMPLAZAR por el número real: 593 + móvil sin el cero inicial (12 dígitos en total).
  whatsappNumber: "593963294242",
  origin: "Guayaquil",
  defaultDepartureTime: "7:00 AM",
  defaultReturnTime: "5:00 PM",
  maxPassengers: 10,
  carousel: [
    { image: img("furgoneta_completa.jpeg"), label: "Exterior con parrilla en el techo" },
    { image: img("asientos_recogidos.jpeg"), label: "Interior con pasillo libre para subir" },
    { image: img("asientos_traseros.jpeg"), label: "Fila trasera para tres personas" },
    { image: img("asientos_plegados.jpeg"), label: "Asiento abatible abierto" },
    { image: img("furgoneta_parte_trasera.jpeg"), label: "Puertas traseras y maletero", position: "50% 40%" },
  ],
  // La anon key es pública por diseño: solo permite lo que Supabase autoriza a visitantes.
  supabase: {
    url: "https://ufjbmgvpyzxymmuenkhq.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmamJtZ3ZweXp4eW1tdWVua2hxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1ODYwNDksImV4cCI6MjExMDE2MjA0OX0.jPsF6S-erXL64lok2vPmGnxgpn2Kj0FNJniWazfbbO4",
    businessId: "e8d02d7f-6958-4a44-ab88-30e3efcc0c6a",
  },
  // Sin tarifa por km en el respaldo: preferimos no estimar antes que estimar con un valor viejo.
  fallbackQuote: { tarifa_km_total: null, km_margen: 0, capacidad: 10, redondeo_5: true },
  // "slug" debe coincidir con el de Supabase. "price" es la tarifa normal de respaldo.
  destinations: [
    { slug: "manta", kind: "Playa", name: "Manta", price: 200, regularPrice: null, image: null, description: "Ciudad costera de Manabí para una escapada en grupo." },
    { slug: "villamil", kind: "Playa", name: "Villamil Playas", price: 100, regularPrice: 120, image: img("villamil.jpg"), description: "La playa más cercana a Guayaquil para un día completo en grupo." },
    { slug: "san-pablo", kind: "Playa", name: "San Pablo", price: 130, regularPrice: 150, image: img("san pablo.jpg"), description: "Una costa más tranquila para descansar con tu grupo." },
    { slug: "salinas", kind: "Playa", name: "Salinas", price: 140, regularPrice: 165, image: img("salinas.jpg"), description: "Malecón y playa urbana para pasear sin complicaciones." },
    { slug: "ayangue", kind: "Playa", name: "Ayangue", price: 160, regularPrice: 185, image: img("ayangue.jpg"), description: "Bahía de aguas calmas para desconectarte junto al mar." },
    { slug: "montanita", kind: "Playa", name: "Montañita", price: 170, regularPrice: 190, image: img("montañita.jpg"), description: "La escapada con más ambiente de la ruta." },
    { slug: "garza-roja", kind: "Parque", notice: "Abre 9:00 AM", name: "Garza Roja", price: 55, regularPrice: null, image: null, description: "Una escapada recreacional cercana para disfrutar el día en grupo." },
  ],
};
