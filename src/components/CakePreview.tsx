// An illustrated preview that changes with every choice in the builder:
// size and tiers, flavour (shown in a cut slice), finish, buttercream colour,
// decorations, the name topper, extras and party add-ons.
// It is a guide only, not an exact likeness of the finished cake.


interface Props {
  tiers: number;
  tall?: boolean;
  wide?: boolean;
  colour: string;
  finish: string;
  decorations: string[];
  topperText?: string;
  /** Flavour id, e.g. "fl-chocolate". Shown as the sponge in a cut slice. */
  flavour?: string;
  extras?: string[];
  addons?: string[];
  /** Prefix for the SVG clip ids; give each preview on one page its own. */
  idPrefix?: string;
  className?: string;
}

interface FlavourLook {
  sponge: string;
  /** Filling between the sponge layers; null means it uses the buttercream colour. */
  filling: string | null;
  crumbs?: string;
}

// Sponge and filling colours for each flavour in the menu. Unknown flavours
// (for example ones Emily adds later) fall back to a vanilla-style sponge.
export const FLAVOUR_LOOKS: Record<string, FlavourLook> = {
  "fl-vanilla": { sponge: "#F3DDA6", filling: null },
  "fl-chocolate": { sponge: "#5A3527", filling: "#3F241A" },
  "fl-red-velvet": { sponge: "#A2282F", filling: "#FBF4EC" },
  "fl-lemon-raspberry": { sponge: "#F6E07C", filling: "#C2405A" },
  "fl-cookies-cream": { sponge: "#4A2E24", filling: "#F5EFE6", crumbs: "#2B1A14" },
  "fl-gf-vanilla": { sponge: "#ECD496", filling: null },
  "fl-vegan-chocolate": { sponge: "#4E2E22", filling: "#6B4434" },
};
const DEFAULT_LOOK: FlavourLook = { sponge: "#F1D9A0", filling: null };

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount);
  const g = clamp(((n >> 8) & 0xff) + amount);
  const b = clamp((n & 0xff) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

const smooth = { transition: "fill 300ms ease, opacity 300ms ease" } as const;

export function CakePreview({
  tiers,
  tall,
  wide,
  colour,
  finish,
  decorations,
  topperText,
  flavour,
  extras = [],
  addons = [],
  idPrefix = "cake",
  className,
}: Props) {
  const base = /^#[0-9a-fA-F]{6}$/.test(colour) ? colour : "#F2C4CE";
  const dark = shade(base, -28);
  const light = shade(base, 22);
  const look = flavour ? FLAVOUR_LOOKS[flavour] ?? DEFAULT_LOOK : null;
  const has = (id: string) => decorations.includes(id);
  const hasExtra = (id: string) => extras.includes(id) || addons.includes(id);
  const semi = finish === "fin-semi-naked";
  const uid = idPrefix;

  const layers =
    tiers >= 2
      ? [
          { w: 190, h: 92, y: 300 },
          { w: 130, h: 80, y: 220 },
        ]
      : [{ w: wide ? 210 : 170, h: tall ? 150 : 110, y: 300 }];
  const top = layers[layers.length - 1];
  const topY = top.y - top.h;

  // Sponge stripes for a layer, used by the cut slice and the semi-naked finish.
  const stripes = (x: number, y: number, w: number, h: number, key: string) => {
    if (!look) return null;
    const n = h > 120 ? 4 : 3;
    const fill = look.filling ?? light;
    const fillH = 6;
    const spongeH = (h - fillH * (n - 1)) / n;
    return (
      <g key={key} data-testid={`${key}-stripes`}>
        {Array.from({ length: n }).map((_, i) => {
          const sy = y + i * (spongeH + fillH);
          return (
            <g key={i}>
              <rect x={x} y={sy} width={w} height={spongeH} fill={look.sponge} style={smooth} />
              {i < n - 1 && <rect x={x} y={sy + spongeH} width={w} height={fillH} fill={fill} style={smooth} />}
            </g>
          );
        })}
        {look.crumbs &&
          Array.from({ length: 10 }).map((_, i) => (
            <circle key={`c${i}`} cx={x + 4 + ((i * 17) % Math.max(8, w - 8))} cy={y + 6 + ((i * 29) % Math.max(8, h - 12))} r="1.6" fill={look.crumbs} />
          ))}
      </g>
    );
  };

  const description = [
    tiers >= 2 ? "Two tier cake" : tall ? "Tall cake" : "Cake",
    flavour && look ? "with a cut slice showing the flavour" : "",
    finish ? `in ${finish.replace("fin-", "").replace("-", " ")} finish` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      viewBox="0 0 300 380"
      role="img"
      aria-label={`Preview of your cake. ${description}.`}
      className={className}
      data-testid="cake-preview"
      data-flavour={flavour ?? ""}
      data-finish={finish}
      data-colour={base}
      data-tiers={tiers}
    >
      <ellipse cx="150" cy="322" rx="125" ry="14" fill="#e9dcd6" />
      <rect x="40" y="300" width="220" height="14" rx="7" fill="#d9c7bf" />

      {layers.map((l, i) => {
        const x = 150 - l.w / 2;
        const y = l.y - l.h;
        return (
          <g key={i} data-testid={`tier-${i}`}>
            {semi && look ? (
              <>
                {/* Semi-naked: sponge shows through a thin scrape of buttercream. */}
                <clipPath id={`${uid}-semi-${i}`}>
                  <rect x={x} y={y} width={l.w} height={l.h} rx="8" />
                </clipPath>
                <g clipPath={`url(#${uid}-semi-${i})`}>{stripes(x, y, l.w, l.h, `semi-${i}`)}</g>
                <rect x={x} y={y} width={l.w} height={l.h} rx="8" fill={base} opacity="0.45" style={smooth} />
              </>
            ) : (
              <rect x={x} y={y} width={l.w} height={l.h} rx="8" fill={semi ? "#e8cfa8" : base} style={smooth} />
            )}
            {semi && !look && <rect x={x} y={y} width={l.w} height={l.h} rx="8" fill={base} opacity="0.55" style={smooth} />}
            <clipPath id={`${uid}-tier-${i}`}>
              <rect x={x} y={y} width={l.w} height={l.h} rx="8" />
            </clipPath>
            <g clipPath={`url(#${uid}-tier-${i})`}>
            {finish === "fin-painted" && (
              <g opacity=".6">
                <path d={`M${x + 10} ${l.y - l.h * 0.35} q 30 -22 60 0 t 60 0 t 60 0`} stroke={dark} strokeWidth="9" fill="none" strokeLinecap="round" />
                <path d={`M${x + 18} ${l.y - l.h * 0.65} q 26 -14 52 0 t 52 0`} stroke={light} strokeWidth="7" fill="none" strokeLinecap="round" />
              </g>
            )}
            {finish === "fin-fondant" && (
              <>
                <rect x={x} y={l.y - 10} width={l.w} height="10" rx="5" fill={dark} opacity=".5" />
                <rect x={x + 4} y={y + 3} width={l.w - 8} height="5" rx="2.5" fill="#fff" opacity=".35" />
              </>
            )}
            {finish === "fin-buttercream" && <rect x={x + 6} y={y + 6} width={l.w - 12} height="4" rx="2" fill="#fff" opacity=".3" />}
            </g>
            {/* Cut slice on the bottom tier, showing the flavour inside. */}
            {i === 0 && look && !semi && (
              <g data-testid="flavour-slice">
                {stripes(x + l.w - 46, y + 4, 42, l.h - 8, "slice")}
                <rect x={x + l.w - 46} y={y + 4} width="42" height={l.h - 8} fill="none" stroke={dark} strokeOpacity=".35" strokeWidth="1.5" />
              </g>
            )}
            {finish === "fin-drip" && (
              <path
                d={`M${x} ${y + 2} h ${l.w} v 14 ${Array.from({ length: 6 })
                  .map((_, k) => `q -${l.w / 12} ${k % 2 ? 26 : 12} -${l.w / 6} 0`)
                  .join(" ")} z`}
                fill="#5a3527"
                data-testid="drip"
              />
            )}
            {has("dec-gold-leaf") && <path d={`M${x + l.w - 34} ${y + 24} l 14 6 l -6 12 l -12 -4 z`} fill="#c9a24f" />}
          </g>
        );
      })}

      {has("dec-sprinkles") &&
        Array.from({ length: 14 }).map((_, i) => (
          <rect
            key={i}
            x={150 - top.w / 2 + 10 + ((i * 37) % (top.w - 20))}
            y={topY + 4 + ((i * 13) % 10)}
            width="7"
            height="2.5"
            rx="1"
            fill={["#f6a5c0", "#9ed3f0", "#f9d77e", "#b7e3a8"][i % 4]}
            transform={`rotate(${(i * 47) % 180} ${150 - top.w / 2 + 10 + ((i * 37) % (top.w - 20))} ${topY + 6})`}
          />
        ))}
      {has("dec-macarons") &&
        [-40, -14, 12, 38].map((dx, i) => (
          <g key={i} transform={`translate(${150 + dx} ${topY - 8})`}>
            <ellipse rx="11" ry="5" fill={["#f6b6c8", "#c9e4c5", "#f7dc9b", "#cdb8e0"][i]} />
            <ellipse cy="5" rx="11" ry="5" fill={["#f6b6c8", "#c9e4c5", "#f7dc9b", "#cdb8e0"][i]} />
          </g>
        ))}
      {has("dec-fresh-flowers") &&
        [
          [-34, 0, "#f3a6b7"],
          [-14, -10, "#fff1f3"],
          [8, -2, "#e98ea4"],
        ].map(([dx, dy, c], i) => (
          <g key={i} transform={`translate(${150 + Number(dx) + top.w / 4} ${topY + Number(dy)})`}>
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse key={a} rx="6" ry="10" fill={String(c)} transform={`rotate(${a}) translate(0 -7)`} />
            ))}
            <circle r="4" fill="#f5d27a" />
          </g>
        ))}
      {has("dec-butterflies") &&
        [
          [-60, 40],
          [64, 70],
        ].map(([dx, dy], i) => (
          <g key={i} transform={`translate(${150 + dx} ${topY + dy})`} fill="#9b7fc4" opacity=".9">
            <ellipse cx="-6" rx="7" ry="10" transform="rotate(-20)" />
            <ellipse cx="6" rx="7" ry="10" transform="rotate(20)" />
          </g>
        ))}

      {/* Candles and sparklers sit on top, behind the topper. */}
      {hasExtra("ext-candles") &&
        [-30, -10, 10, 30].map((dx, i) => (
          <g key={i} data-testid="candle">
            <rect x={150 + dx - 2} y={topY - 22} width="4" height="22" rx="1.5" fill="#c9a24f" />
            <ellipse cx={150 + dx} cy={topY - 26} rx="3" ry="5" fill="#f9b233" />
          </g>
        ))}
      {hasExtra("add-sparklers") &&
        [-44, 44].map((dx, i) => (
          <g key={i} data-testid="sparkler" stroke="#f5c542" strokeWidth="1.5">
            <line x1={150 + dx} y1={topY} x2={150 + dx} y2={topY - 34} stroke="#9a8c7a" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <line key={a} x1={150 + dx} y1={topY - 38} x2={150 + dx + 7 * Math.cos((a * Math.PI) / 180)} y2={topY - 38 + 7 * Math.sin((a * Math.PI) / 180)} />
            ))}
          </g>
        ))}
      {hasExtra("add-number-candle") && (
        <text x="104" y={topY - 4} fontFamily="var(--font-bodoni), serif" fontSize="30" fontWeight="700" fill="#c9a24f" data-testid="number-candle">
          1
        </text>
      )}

      {has("dec-topper") && (
        <g>
          <line x1="128" y1={topY - 4} x2="128" y2={topY - 46} stroke="#b8955a" strokeWidth="2" />
          <line x1="172" y1={topY - 4} x2="172" y2={topY - 46} stroke="#b8955a" strokeWidth="2" />
          <text
            x="150"
            y={topY - 50}
            textAnchor="middle"
            fontFamily="var(--font-great-vibes), cursive"
            fontSize={(topperText?.length ?? 0) > 10 ? 24 : 32}
            fill="#b8955a"
            data-testid="topper-text"
          >
            {topperText || "Your name"}
          </text>
        </g>
      )}

      {/* Extras sit on the board beside the cake. */}
      {hasExtra("ext-cupcakes") &&
        [22, 278].map((cx, i) => (
          <g key={i} data-testid="cupcake" transform={`translate(${cx} 300)`}>
            <path d="M-12 0 L-9 -16 H9 L12 0 Z" fill="#e8cfa8" />
            <ellipse cy="-18" rx="12" ry="8" fill={base} style={smooth} />
          </g>
        ))}
      {hasExtra("ext-cake-pops") &&
        [36, 264].map((cx, i) => (
          <g key={i} data-testid="cake-pop">
            <line x1={cx} y1={300} x2={cx} y2={276} stroke="#cbbdb2" strokeWidth="2" />
            <circle cx={cx} cy={272} r="7" fill={light} style={smooth} />
          </g>
        ))}
      {hasExtra("ext-cookies") &&
        [62, 238].map((cx, i) => (
          <g key={i} data-testid="cookie">
            <ellipse cx={cx} cy={309} rx="13" ry="5" fill="#e2b77c" />
            <ellipse cx={cx} cy={308} rx="9" ry="3" fill={base} style={smooth} />
          </g>
        ))}
      {hasExtra("add-box-upgrade") && (
        <g data-testid="gift-box" opacity=".9">
          <rect x="248" y="338" width="30" height="24" rx="2" fill="#f3e4dc" stroke="#d9c7bf" />
          <rect x="261" y="338" width="4" height="24" fill="#b4506e" />
        </g>
      )}
    </svg>
  );
}
