export type StudioTool =
  | 'move'
  | 'artboard'
  | 'rect_marquee'
  | 'ellipse_marquee'
  | 'row_marquee'
  | 'col_marquee'
  | 'lasso'
  | 'poly_lasso'
  | 'mag_lasso'
  | 'quick_select'
  | 'magic_wand'
  | 'object_select'
  | 'crop'
  | 'slice'
  | 'frame'
  | 'eyedropper'
  | 'ruler'
  | 'spot_healing'
  | 'patch'
  | 'brush'
  | 'pencil'
  | 'clone_stamp'
  | 'pattern_stamp'
  | 'history_brush'
  | 'eraser'
  | 'magic_eraser'
  | 'gradient'
  | 'paint_bucket'
  | 'blur_tool'
  | 'sharpen_tool'
  | 'smudge_tool'
  | 'mixer_brush'
  | 'dodge'
  | 'burn'
  | 'sponge'
  | 'pen'
  | 'freeform_pen'
  | 'text_h'
  | 'text_v'
  | 'path_select'
  | 'direct_select'
  | 'rect_shape'
  | 'rounded_shape'
  | 'ellipse_shape'
  | 'triangle_shape'
  | 'diamond_shape'
  | 'pentagon_shape'
  | 'hexagon_shape'
  | 'star_shape'
  | 'arrow_shape'
  | 'line_shape'
  | 'hand'
  | 'rotate_view'
  | 'zoom_tool';

export interface SubToolDef {
  id: StudioTool;
  label: string;
  shortcut?: string;
  description: string;
}

export interface ToolGroupDef {
  id: string;
  defaultTool: StudioTool;
  hasFlyout: boolean;
  tools: SubToolDef[];
}

/**
 * Ordre exact de la barre d'outils Adobe Photoshop de référence (Capture_4_79a5ab93.PNG)
 */
export const PHOTOSHOP_TOOL_GROUPS: ToolGroupDef[] = [
  {
    id: 'move_group',
    defaultTool: 'move',
    hasFlyout: true,
    tools: [
      { id: 'move', label: 'Déplacement', shortcut: 'V', description: 'Déplacer, redimensionner et pivoter les calques' },
      { id: 'artboard', label: 'Plan de travail', shortcut: 'V', description: 'Ajuster les dimensions du plan de travail' },
    ],
  },
  {
    id: 'marquee_group',
    defaultTool: 'rect_marquee',
    hasFlyout: true,
    tools: [
      { id: 'rect_marquee', label: 'Rectangle de sélection', shortcut: 'M', description: 'Tracer une sélection rectangulaire' },
      { id: 'ellipse_marquee', label: 'Ellipse de sélection', shortcut: 'M', description: 'Tracer une sélection elliptique' },
      { id: 'row_marquee', label: 'Rangée unique', description: 'Sélectionner une bande horizontale' },
      { id: 'col_marquee', label: 'Colonne unique', description: 'Sélectionner une bande verticale' },
    ],
  },
  {
    id: 'lasso_group',
    defaultTool: 'mag_lasso',
    hasFlyout: true,
    tools: [
      { id: 'lasso', label: 'Lasso', shortcut: 'L', description: 'Sélection à main levée' },
      { id: 'poly_lasso', label: 'Lasso polygonal', shortcut: 'L', description: 'Sélection par segments droits' },
      { id: 'mag_lasso', label: 'Lasso magnétique', shortcut: 'L', description: 'Sélection aimantée aux contours et repères' },
    ],
  },
  {
    id: 'quick_select_group',
    defaultTool: 'quick_select',
    hasFlyout: true,
    tools: [
      { id: 'quick_select', label: 'Sélection rapide', shortcut: 'W', description: 'Sélectionner rapidement un calque ou une zone' },
      { id: 'magic_wand', label: 'Baguette magique', shortcut: 'W', description: 'Sélectionner les calques de même couleur' },
      { id: 'object_select', label: 'Sélection d’objet', shortcut: 'W', description: 'Encadrer un objet pour le sélectionner' },
    ],
  },
  {
    id: 'crop_group',
    defaultTool: 'crop',
    hasFlyout: true,
    tools: [
      { id: 'crop', label: 'Recadrage', shortcut: 'C', description: 'Recadrer le canevas selon un cadre interactif' },
      { id: 'slice', label: 'Tranche', shortcut: 'C', description: 'Placer des repères de découpe d’export' },
    ],
  },
  {
    id: 'frame_group',
    defaultTool: 'frame',
    hasFlyout: false,
    tools: [
      { id: 'frame', label: 'Image (Cadre)', shortcut: 'K', description: 'Créer un cadre réservé pour une photo ou un visuel' },
    ],
  },
  {
    id: 'eyedropper_group',
    defaultTool: 'eyedropper',
    hasFlyout: true,
    tools: [
      { id: 'eyedropper', label: 'Pipette', shortcut: 'I', description: 'Prélever une couleur sur le canevas' },
      { id: 'ruler', label: 'Règle', shortcut: 'I', description: 'Mesurer la distance et l’angle entre deux points' },
    ],
  },
  {
    id: 'healing_group',
    defaultTool: 'spot_healing',
    hasFlyout: true,
    tools: [
      { id: 'spot_healing', label: 'Correcteur localisé', shortcut: 'J', description: 'Masquer ou lisser localement une imperfection' },
      { id: 'patch', label: 'Pièce', shortcut: 'J', description: 'Appliquer une retouche douce de couleur voisine' },
    ],
  },
  {
    id: 'brush_group',
    defaultTool: 'brush',
    hasFlyout: true,
    tools: [
      { id: 'brush', label: 'Pinceau', shortcut: 'B', description: 'Peindre librement avec la couleur de premier plan' },
      { id: 'pencil', label: 'Crayon', shortcut: 'B', description: 'Tracer des lignes nettes et dures' },
    ],
  },
  {
    id: 'stamp_group',
    defaultTool: 'clone_stamp',
    hasFlyout: true,
    tools: [
      { id: 'clone_stamp', label: 'Tampon de duplication', shortcut: 'S', description: 'Alt+clic pour prélever une zone, puis peindre' },
      { id: 'pattern_stamp', label: 'Tampon de motif', shortcut: 'S', description: 'Peindre un motif graphique répété' },
    ],
  },
  {
    id: 'history_group',
    defaultTool: 'history_brush',
    hasFlyout: true,
    tools: [
      { id: 'history_brush', label: 'Forme d’historique', shortcut: 'Y', description: 'Restaurer l’état précédent d’un calque' },
    ],
  },
  {
    id: 'eraser_group',
    defaultTool: 'eraser',
    hasFlyout: true,
    tools: [
      { id: 'eraser', label: 'Gomme', shortcut: 'E', description: 'Effacer librement avec la couleur d’arrière-plan' },
      { id: 'magic_eraser', label: 'Gomme magique', shortcut: 'E', description: 'Rendre transparent ou supprimer le calque cliqué' },
    ],
  },
  {
    id: 'gradient_group',
    defaultTool: 'gradient',
    hasFlyout: true,
    tools: [
      { id: 'gradient', label: 'Dégradé', shortcut: 'G', description: 'Tirer une ligne pour créer un dégradé premier → arrière-plan' },
      { id: 'paint_bucket', label: 'Pot de peinture', shortcut: 'G', description: 'Remplir le calque ou le fond cliqué' },
    ],
  },
  {
    id: 'blur_group',
    defaultTool: 'blur_tool',
    hasFlyout: true,
    tools: [
      { id: 'blur_tool', label: 'Goutte d’eau (Flou)', description: 'Adoucir et flouter progressivement un calque' },
      { id: 'sharpen_tool', label: 'Netteté', description: 'Renforcer le contraste et la netteté d’un calque' },
      { id: 'smudge_tool', label: 'Doigt', description: 'Estomper et étirer la couleur par glissement' },
    ],
  },
  {
    id: 'mixer_group',
    defaultTool: 'mixer_brush',
    hasFlyout: false,
    tools: [
      { id: 'mixer_brush', label: 'Pinceau mélangeur', description: 'Mélanger doucement la couleur de premier plan sur le canevas' },
    ],
  },
  {
    id: 'dodge_group',
    defaultTool: 'dodge',
    hasFlyout: true,
    tools: [
      { id: 'dodge', label: 'Densité - (Éclaircir)', shortcut: 'O', description: 'Éclaircir progressivement le calque cliqué' },
      { id: 'burn', label: 'Densité + (Assombrir)', shortcut: 'O', description: 'Assombrir progressivement le calque cliqué' },
      { id: 'sponge', label: 'Éponge (Saturation)', shortcut: 'O', description: 'Augmenter ou réduire la saturation d’un calque' },
    ],
  },
  {
    id: 'pen_group',
    defaultTool: 'pen',
    hasFlyout: true,
    tools: [
      { id: 'pen', label: 'Plume', shortcut: 'P', description: 'Cliquer pour placer des points d’ancrage vectoriels' },
      { id: 'freeform_pen', label: 'Plume libre', shortcut: 'P', description: 'Tracer un chemin vectoriel à main levée' },
    ],
  },
  {
    id: 'text_group',
    defaultTool: 'text_h',
    hasFlyout: true,
    tools: [
      { id: 'text_h', label: 'Texte horizontal', shortcut: 'T', description: 'Cliquer sur le canevas pour créer un texte horizontal' },
      { id: 'text_v', label: 'Texte vertical', shortcut: 'T', description: 'Cliquer sur le canevas pour créer un texte vertical' },
    ],
  },
  {
    id: 'path_select_group',
    defaultTool: 'path_select',
    hasFlyout: true,
    tools: [
      { id: 'path_select', label: 'Sélection de tracé', shortcut: 'A', description: 'Sélectionner et déplacer un tracé ou une forme' },
      { id: 'direct_select', label: 'Sélection directe', shortcut: 'A', description: 'Afficher et ajuster les points d’ancrage d’un calque' },
    ],
  },
  {
    id: 'shape_group',
    defaultTool: 'rect_shape',
    hasFlyout: true,
    tools: [
      { id: 'rect_shape', label: 'Rectangle', shortcut: 'U', description: 'Glisser pour dessiner un rectangle' },
      { id: 'rounded_shape', label: 'Rectangle arrondi', shortcut: 'U', description: 'Glisser pour dessiner un rectangle arrondi' },
      { id: 'ellipse_shape', label: 'Ellipse', shortcut: 'U', description: 'Glisser pour dessiner une ellipse ou un cercle' },
      { id: 'triangle_shape', label: 'Triangle', shortcut: 'U', description: 'Glisser pour dessiner un triangle' },
      { id: 'diamond_shape', label: 'Losange', shortcut: 'U', description: 'Glisser pour dessiner un losange' },
      { id: 'pentagon_shape', label: 'Pentagone', shortcut: 'U', description: 'Glisser pour dessiner un pentagone' },
      { id: 'hexagon_shape', label: 'Hexagone', shortcut: 'U', description: 'Glisser pour dessiner un hexagone' },
      { id: 'star_shape', label: 'Étoile', shortcut: 'U', description: 'Glisser pour dessiner une étoile' },
      { id: 'arrow_shape', label: 'Flèche', shortcut: 'U', description: 'Glisser pour dessiner une flèche' },
      { id: 'line_shape', label: 'Trait', shortcut: 'U', description: 'Glisser pour tracer une ligne droite' },
    ],
  },
  {
    id: 'hand_group',
    defaultTool: 'hand',
    hasFlyout: true,
    tools: [
      { id: 'hand', label: 'Main', shortcut: 'H', description: 'Glisser pour naviguer dans le canevas' },
      { id: 'rotate_view', label: 'Rotation de la vue', shortcut: 'H', description: 'Incliner temporairement l’angle d’affichage' },
    ],
  },
  {
    id: 'zoom_group',
    defaultTool: 'zoom_tool',
    hasFlyout: false,
    tools: [
      { id: 'zoom_tool', label: 'Zoom', shortcut: 'Z', description: 'Clic pour zoomer, Alt+clic pour dézoomer' },
    ],
  },
];

export const ALL_SUB_TOOLS: SubToolDef[] = PHOTOSHOP_TOOL_GROUPS.flatMap((g) => g.tools);

export function getSubToolDef(tool: StudioTool): SubToolDef {
  return ALL_SUB_TOOLS.find((t) => t.id === tool) ?? ALL_SUB_TOOLS[0];
}

export function getGroupForTool(tool: StudioTool): ToolGroupDef {
  return PHOTOSHOP_TOOL_GROUPS.find((g) => g.tools.some((t) => t.id === tool)) ?? PHOTOSHOP_TOOL_GROUPS[0];
}

export const isSelectionTool = (t: StudioTool): boolean =>
  t === 'rect_marquee' ||
  t === 'ellipse_marquee' ||
  t === 'row_marquee' ||
  t === 'col_marquee' ||
  t === 'lasso' ||
  t === 'poly_lasso' ||
  t === 'mag_lasso' ||
  t === 'quick_select' ||
  t === 'magic_wand' ||
  t === 'object_select';

export const isShapeDrawTool = (t: StudioTool): boolean =>
  t === 'rect_shape' ||
  t === 'rounded_shape' ||
  t === 'ellipse_shape' ||
  t === 'triangle_shape' ||
  t === 'diamond_shape' ||
  t === 'pentagon_shape' ||
  t === 'hexagon_shape' ||
  t === 'star_shape' ||
  t === 'arrow_shape' ||
  t === 'line_shape';

export const isStrokeTool = (t: StudioTool): boolean =>
  t === 'brush' ||
  t === 'pencil' ||
  t === 'eraser' ||
  t === 'spot_healing' ||
  t === 'patch' ||
  t === 'clone_stamp' ||
  t === 'pattern_stamp' ||
  t === 'mixer_brush' ||
  t === 'smudge_tool' ||
  t === 'history_brush';
