// ============================================================
// CONTENT — the single source of truth for both prototypes.
// Think of this like a Liquid data file / a Dataverse table:
// edit text here and both the map and the quest scroll update.
// ============================================================

export const LINKEDIN = "https://www.linkedin.com/in/angelica-mora1";
export const EMAIL = "angelica.mora9373@gmail.com";
export const RESUME = "../../assets/resume.pdf";

export const hero = {
  eyebrow: "Aspiring Financial Data Specialist",
  name: "Angelica Mora",
  lede: "I analyze data to uncover insights that drive smarter financial and strategic decisions.",
};

// Public-domain paintings (Open Access). Every place below points to one of these.
export const art = {
  home: {
    file: "home.jpg", title: "Heart of the Andes", artist: "Frederic Edwin Church", date: "1859",
    museum: "The Metropolitan Museum of Art", url: "https://www.metmuseum.org/art/collection/search/10481",
  },
  village: {
    file: "village.jpg", title: "View on the Catskill—Early Autumn", artist: "Thomas Cole", date: "1836–37",
    museum: "The Metropolitan Museum of Art", url: "https://www.metmuseum.org/art/collection/search/10501",
  },
  guild: {
    file: "guild.jpg", title: "View of Delphi with a Procession", artist: "Claude Lorrain", date: "1673",
    museum: "Art Institute of Chicago", url: "https://www.artic.edu/artworks/43145",
  },
  ruins: {
    file: "ruins.jpg", title: "Landscape with the Ruins of the Castle of Egmond", artist: "Jacob van Ruisdael", date: "1650–55",
    museum: "Art Institute of Chicago", url: "https://www.artic.edu/artworks/60755",
  },
  oracle: {
    file: "oracle.jpg", title: "The Titan's Goblet", artist: "Thomas Cole", date: "1833",
    museum: "The Metropolitan Museum of Art", url: "https://www.metmuseum.org/art/collection/search/10499",
  },
  pond: {
    file: "pond.jpg", title: "Water Lilies", artist: "Claude Monet", date: "1906",
    museum: "Art Institute of Chicago", url: "https://www.artic.edu/artworks/16568",
  },
  shore: {
    file: "shore.jpg", title: "The Coast of Labrador", artist: "William Bradford", date: "1866",
    museum: "Art Institute of Chicago", url: "https://www.artic.edu/artworks/100489",
  },
};

// The places in the world. `id` doubles as the quest id.
// mapX / mapY = where the glowing marker sits on the overworld painting (0–1).
export const places = [
  { id: "village", name: "The Village", section: "About", icon: "🏡", art: "village", mapX: 0.36, mapY: 0.66,
    quest: "Visit the Village" },
  { id: "guild", name: "The Guild Hall", section: "Experience", icon: "⚔️", art: "guild", mapX: 0.13, mapY: 0.64,
    quest: "Read the Guild Hall records" },
  { id: "ruins", name: "The Ancient Ruins", section: "Projects", icon: "🏛️", art: "ruins", mapX: 0.47, mapY: 0.8,
    quest: "Explore the Ancient Ruins" },
  { id: "pond", name: "The Lily Pond", section: "Tools", icon: "🪷", art: "pond", mapX: 0.6, mapY: 0.9,
    quest: "Skip stones at the Lily Pond" },
  { id: "oracle", name: "The Oracle's Goblet", section: "FAQ", icon: "🔮", art: "oracle", mapX: 0.86, mapY: 0.78,
    quest: "Ask the Oracle" },
  { id: "shore", name: "The Far Shore", section: "Contact", icon: "🌊", art: "shore", mapX: 0.75, mapY: 0.95,
    quest: "Reach the Far Shore" },
];

// Bonus quests that are not places.
export const bonusQuests = [
  { id: "bottle", quest: "Uncork the message in a bottle" },
];

export const about =
  "Aspiring Financial Data Specialist and expert in Data Analytics & Financial Insights with practical experience from internships and academic projects. Expertise extends to Excel, SQL and Tableau, enabling her to create data-driven solutions & strategic financial insights. Currently working towards an FP&A specialization.";

export const skills = [
  "Advanced Excel", "SQL", "Tableau", "Forecast Pro", "SAP", "Python", "R",
  "NLP for Market Sentiment", "Machine Learning Fundamentals", "Data Storytelling",
];

export const tools = ["Excel", "SQL", "Tableau", "Power BI", "Python", "R", "SAP", "Forecast Pro", "Notion", "Glide"];

export const experience = [
  { date: "Sep 2025 – Present", role: "Business Analyst", org: "Heritage Grocers Group" },
  { date: "Aug – Sep 2025", role: "Risk Management Intern", org: "Western National Group" },
  { date: "Jan 2024 – May 2025", role: "Supplemental Instructor, Economics", org: "CSU Fullerton" },
  { date: "Jul – Sep 2024", role: "Web3 Security Data Analytics Extern", org: "Webacy" },
  { date: "Jun – Sep 2024", role: "Health Data & Analytics Intern", org: "Broadstreet Institute" },
  { date: "Feb – Apr 2024", role: "Market Research & Analytics Extern", org: "Mobalytics" },
];

export const projects = [
  {
    tag: "IT Consulting", title: "Tuffy IT Solutions", relic: "The Booking Scroll",
    text: "Redesigned a hotel's manual conference room booking system as part of a student IT consulting project.",
    stats: [["3-yr ROI (est.)", "36.14%"], ["Booking revenue (proj.)", "+25–30%"]],
    url: "https://angelicamora.framer.website/projects/tuffyitsolutions-case-study",
  },
  {
    tag: "Database Design", title: "Campus Threadz", relic: "The Merchant's Ledger",
    text: "Developed a scalable database solution to help Campus Threadz unify operations across in-store and online channels.",
    stats: [["Data redundancy", "−50%"], ["Inventory accuracy", "+90%"]],
    url: "https://angelicamora.framer.website/projects/campus-threadz-inventory-sales-database",
  },
  {
    tag: "Power BI", title: "Vendor Risk & Compliance", relic: "The Watchtower Lens",
    text: "A Power BI dashboard that helps track vendor insurance compliance and risk across multiple properties.",
    stats: [["High-risk vendors", "70"], ["Vendors in compliance", "18%"]],
    url: "https://angelicamora.framer.website/projects/vendor-risk-compliance---multi-property-tracker",
  },
  {
    tag: "Machine Learning", title: "Predicting Chronic Kidney Disease", relic: "The Healer's Codex",
    text: "Developed a machine learning solution to predict chronic kidney disease using clinical data from 400 patients.",
    stats: [["Decision tree accuracy", "100%"], ["k-NN error rate", "4%"]],
    url: "https://angelicamora.framer.website/projects/predicting-chronic-kidney-disease:-a-machine-learning-approach",
  },
];

export const faq = [
  { q: "What has been your proudest achievement?", a: "Your answer here." },
  { q: "How do you approach learning new tools or topics?", a: "Your answer here." },
  { q: "What's a challenge you overcame in a project?", a: "Your answer here." },
];
