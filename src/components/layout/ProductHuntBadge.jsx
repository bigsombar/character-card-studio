import { Box } from '@mui/material';

const BADGE_HREF =
    'https://www.producthunt.com/products/character-card-studio?embed=true&utm_source=badge-featured&utm_medium=badge&utm_campaign=badge-character-card-studio';
const BADGE_SRC =
    'https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1338554&theme=dark&t=1796128859692';
const BADGE_ALT = 'Character Card Studio - Local-first editor for CCv3 character cards and lorebooks | Product Hunt';

// The widget is a 250×54 SVG; every other size keeps that ratio so it never distorts.
const RATIO = 250 / 54;

/**
 * Official Product Hunt "featured" badge. Rendered at whatever height the caller asks for and
 * always opens the launch page in a new tab.
 */
export default function ProductHuntBadge({ height = 54, sx }) {
    return (
        <Box
            component="a"
            href={BADGE_HREF}
            rel="noopener noreferrer"
            sx={{ display: 'inline-flex', flexShrink: 0, lineHeight: 0, ...sx }}
            target="_blank"
        >
            <Box
                component="img"
                alt={BADGE_ALT}
                height={Math.round(height)}
                src={BADGE_SRC}
                sx={{ display: 'block', height: `${height}px`, width: `${Math.round(height * RATIO)}px` }}
                width={Math.round(height * RATIO)}
            />
        </Box>
    );
}
