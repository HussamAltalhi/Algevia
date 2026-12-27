/** The laboratories of the Graphing & Visualisation page, in the order of their tabs; also found by the search. */
export const VIZ_TOOLS = ['functions', 'calculus', 'linear', 'vectors', 'probability', 'discrete'] as const;
export type VizTool = (typeof VIZ_TOOLS)[number];
