export type ModuleRoute =
  | 'dashboard'
  | 'design'
  | 'carousel'
  | 'import'
  | 'reconstruct'
  | 'production'
  | 'inspiration'
  | 'templates'
  | 'brand'
  | 'content'
  | 'projects'
  | 'assets'
  | 'automation'
  | 'ai'
  | 'personalize'
  | 'settings';

export type ConnectivityState = 'online' | 'offline' | 'reconnecting' | 'limited';

export type ThemeMode = 'light' | 'dark';

export type AuthMethod = 'pin' | 'password' | 'none';

export type TargetPlatform = 'desktop' | 'web' | 'mobile';

export interface UserProfile {
  id: string;
  fullName: string;
  roleTitle: string;
  email: string;
  avatarUrl: string;
  authMethod: AuthMethod;
  credentialHash: string | null;
  credentialSalt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  description: string;
  primaryLanguage: 'fr' | 'en';
  storagePathLabel: string;
  defaultFormat: DesignFormatId;
  autosaveEnabled: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface BrandColor {
  id: string;
  name: string;
  hex: string;
  role: 'Primaire' | 'Accent' | 'Texte' | 'Fond' | 'Neutre';
}

export interface BrandFont {
  id: string;
  name: string;
  family: string;
  usage: 'Titres' | 'Corps' | 'Données';
  weights: string;
}

export interface BrandAsset {
  id: string;
  name: string;
  kind: 'logo_primary' | 'logo_secondary' | 'logo_variation' | 'guideline_pdf' | 'illustration' | 'background';
  url: string;
  mimeType: string;
  sizeLabel: string;
  createdAt: string;
}

export interface BrandKit {
  id: string;
  brandName: string;
  tagline: string;
  voiceTone: string;
  colors: BrandColor[];
  fonts: BrandFont[];
  assets: BrandAsset[];
  presets: Array<{
    id: string;
    name: string;
    backgroundColor: string;
    primaryTextColor: string;
    accentColor: string;
    headingFont: string;
    bodyFont: string;
  }>;
  updatedAt: string;
}

export type DesignFormatId =
  | 'ig_square'
  | 'ig_portrait'
  | 'ig_story'
  | 'fb_post'
  | 'custom';

export interface DesignFormat {
  id: DesignFormatId;
  label: string;
  width: number;
  height: number;
  ratioLabel: string;
}

export type DesignElementType =
  | 'text'
  | 'rect'
  | 'circle'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'arrow'
  | 'line'
  | 'path'
  | 'image'
  | 'icon'
  | 'brush';

export type LayerBlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten';

export interface ImageAdjustments {
  brightness: number; // 0..200 (100 default)
  contrast: number;   // 0..200 (100 default)
  saturation: number; // 0..200 (100 default)
  hue: number;        // -180..180 (0 default)
  grayscale: number;  // 0..100
  sepia: number;      // 0..100
  blur: number;       // 0..24 px
  vignette: number;   // 0..100
  temperature: number;// -50..50
}

export interface BrushPoint {
  x: number;
  y: number;
}

export interface DesignElement {
  id: string;
  type: DesignElementType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  flipX?: boolean;
  flipY?: boolean;
  groupId?: string;
  blendMode?: LayerBlendMode;
  isReferenceLayer?: boolean;
  // Masque de calque non destructif
  maskEnabled?: boolean;
  maskShape?: 'rect' | 'circle' | 'rounded' | 'gradient';
  maskInverted?: boolean;
  maskOpacity?: number;
  // Réglages non destructifs
  adjustments?: ImageAdjustments;
  // Pinceau / dessin
  brushPoints?: BrushPoint[];
  brushSize?: number;
  brushSoftness?: number;
  brushOpacity?: number;
  brushTool?: 'brush' | 'pencil' | 'eraser' | 'healing' | 'clone' | 'smudge';
  isFrame?: boolean;
  frameShape?: 'rect' | 'circle' | 'rounded';
  // Text props
  text?: string;
  verticalText?: boolean;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  fontStyle?: 'normal' | 'italic';
  textUnderline?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  textShadow?: boolean;
  textBackground?: string;
  textOutlineColor?: string;
  textOutlineWidth?: number;
  textTransform?: 'none' | 'uppercase';
  // Fill / Gradient / Stroke / Shadow props
  fill?: string;
  gradientEnabled?: boolean;
  gradientType?: 'linear' | 'radial';
  gradientColor2?: string;
  gradientAngle?: number;
  stroke?: string;
  strokeWidth?: number;
  strokeDash?: 'solid' | 'dashed' | 'dotted';
  borderRadius?: number;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowX?: number;
  shadowY?: number;
  // Custom SVG path
  svgPathData?: string;
  svgViewBox?: string;
  // Image props
  src?: string;
  objectFit?: 'cover' | 'contain';
  // Icon props
  iconName?: 'diamond' | 'arrow-right' | 'quote' | 'star' | 'circle-dot' | 'frame';
}

export interface Design {
  id: string;
  title: string;
  formatId: DesignFormatId;
  width: number;
  height: number;
  backgroundColor: string;
  elements: DesignElement[];
  tags: string[];
  projectId?: string;
  // Print & V3 metadata
  dpi?: number;
  bleedPx?: number;
  safeMarginPx?: number;
  showCropMarks?: boolean;
  colorProfile?: 'RGB' | 'CMYK';
  sourceImportId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Template {
  id: string;
  title: string;
  description: string;
  category: 'Instagram' | 'Branding' | 'Éditorial' | 'Facebook' | 'Carrousel';
  tags: string[];
  favorite: boolean;
  formatId: DesignFormatId;
  width: number;
  height: number;
  backgroundColor: string;
  elements: DesignElement[];
  updatedAt: string;
}

export interface CarouselSlide {
  id: string;
  order: number;
  title: string;
  backgroundColor: string;
  elements: DesignElement[];
}

export interface CarouselProject {
  id: string;
  title: string;
  platform: 'Instagram' | 'LinkedIn' | 'Facebook';
  formatId: 'ig_square' | 'ig_portrait';
  width: number;
  height: number;
  brandPresetId?: string;
  showPageNumber: boolean;
  slides: CarouselSlide[];
  updatedAt: string;
}

export interface InspirationCollection {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface Inspiration {
  id: string;
  title: string;
  source: 'Wikimedia Commons' | 'Unsplash' | 'Pexels' | 'Pixabay' | 'Pinterest (lien)' | 'Local';
  imageUrl: string;
  sourceUrl: string;
  author: string;
  license: string;
  tags: string[];
  collectionId: string;
  notes: string;
  savedOffline: boolean;
  createdAt: string;
}

export interface Asset {
  id: string;
  name: string;
  folder: string;
  kind: 'image' | 'pdf' | 'svg' | 'font' | 'document';
  url: string;
  mimeType: string;
  sizeBytes: number;
  dimensions?: string;
  tags: string[];
  collection: string;
  createdAt: string;
}

export interface ContentCampaign {
  id: string;
  name: string;
  objective: string;
  startDate: string;
  endDate: string;
  status: 'Active' | 'Planifiée' | 'Terminée';
}

export type PublicationStatus = 'Idée' | 'Brouillon' | 'En révision' | 'Planifié' | 'Publié';

export interface ContentPost {
  id: string;
  title: string;
  platform: 'Instagram' | 'Facebook' | 'LinkedIn' | 'Story';
  format: string;
  series: string;
  campaignId?: string;
  scheduledDate: string;
  status: PublicationStatus;
  caption: string;
  hashtags: string;
  designId?: string;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export type TaskStatus = 'À faire' | 'En cours' | 'Validation' | 'Terminé';

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: 'Haute' | 'Moyenne' | 'Basse';
  dueDate: string;
  subtasks: Subtask[];
  attachments: string[];
}

export interface Project {
  id: string;
  name: string;
  client: string;
  description: string;
  deadline: string;
  status: 'En cours' | 'En attente' | 'Terminé';
  tags: string[];
  createdAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  description: string;
  category: 'Export' | 'Organisation' | 'Branding' | 'Sauvegarde';
  triggerLabel: string;
  enabled: boolean;
  requiresPermission: string;
  lastRunAt: string | null;
  runCount: number;
  actionType: 'apply_brand_kit' | 'backup_json' | 'carousel_package' | 'format_bundle' | 'export_summary';
}

export interface AutomationRun {
  id: string;
  ruleId: string;
  ruleName: string;
  status: 'Réussi' | 'Attention';
  summary: string;
  executedAt: string;
}

export interface ExportHistoryItem {
  id: string;
  itemTitle: string;
  kind: 'Design' | 'Carrousel' | 'Template' | 'Brand Kit' | 'Sauvegarde';
  format: 'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF' | 'JSON';
  dimensions: string;
  quality: number;
  createdAt: string;
}

export interface ExportPreset {
  id: string;
  name: string;
  format: 'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF';
  quality: number;
  scale: number;
  dpi: number;
  colorProfile: 'RGB' | 'CMYK';
  transparentBg: boolean;
  includeCropMarks: boolean;
}

export interface ImportRecord {
  id: string;
  fileName: string;
  format: 'PNG' | 'JPEG' | 'WebP' | 'TIFF' | 'BMP' | 'GIF' | 'SVG' | 'PDF' | 'PSD' | 'PSB' | 'AI' | 'ORA' | 'JSON' | 'INCONNU';
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  editableSupport: 'full' | 'partial' | 'flattened' | 'adapter_required';
  hasEditableLayers: boolean;
  estimatedLayers: number;
  detectedTextRegions: number;
  signatureNote: string;
  reportSummary: string;
  previewUrl: string;
  originalPreserved: boolean;
  createdAt: string;
}

export interface DetectedElement {
  id: string;
  type: 'text_heading' | 'text_body' | 'shape' | 'line' | 'image' | 'logo' | 'background';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  estimatedColor: string;
  confidence: number;
  editable: boolean;
  recognizedText?: string;
}

export interface ReconstructionReport {
  id: string;
  sourceTitle: string;
  sourceImageUrl: string;
  width: number;
  height: number;
  backgroundColor: string;
  dominantColors: string[];
  detectedElements: DetectedElement[];
  analysisNotes: string;
  analyzedAt: string;
}

export interface PersonalizationSettings {
  themePreset: 'light' | 'dark' | 'system' | 'custom';
  customAccent: string;
  customBg: string;
  customSurface: string;
  customSidebar: string;
  customText: string;
  workspaceLayout: 'design' | 'photo' | 'carousel' | 'branding' | 'minimal';
  leftPanelVisible: boolean;
  rightPanelVisible: boolean;
  showRulers: boolean;
  interfaceScale: 'compact' | 'normal' | 'comfortable';
  autosaveIntervalSec: number;
  shortcuts: Array<{
    id: string;
    label: string;
    combo: string;
  }>;
}

export interface BackupRecord {
  id: string;
  label: string;
  sizeKb: number;
  checksum: string;
  createdAt: string;
}

export interface ApplicationSettings {
  theme: ThemeMode;
  language: 'fr' | 'en';
  offlineCacheEnabled: boolean;
  gridSnapDefault: boolean;
  defaultExportFormat: 'PNG' | 'JPEG' | 'WebP' | 'SVG' | 'PDF';
  defaultExportQuality: number;
  appVersion: string;
  lastSyncAt: string | null;
}

export interface StudioDatabase {
  schemaVersion: number;
  userProfile: UserProfile;
  workspace: Workspace;
  brandKit: BrandKit;
  projects: Project[];
  tasks: Task[];
  designs: Design[];
  templates: Template[];
  carousels: CarouselProject[];
  inspirations: Inspiration[];
  inspirationCollections: InspirationCollection[];
  assets: Asset[];
  contentPosts: ContentPost[];
  contentCampaigns: ContentCampaign[];
  automationRules: AutomationRule[];
  automationRuns: AutomationRun[];
  exportHistory: ExportHistoryItem[];
  backups: BackupRecord[];
  settings: ApplicationSettings;
  // V3 extensions
  imports?: ImportRecord[];
  reconstructions?: ReconstructionReport[];
  personalization?: PersonalizationSettings;
  exportPresets?: ExportPreset[];
}
