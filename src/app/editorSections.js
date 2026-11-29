import AutoFixHighOutlined from '@mui/icons-material/AutoFixHighOutlined';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import ChatBubbleOutlineOutlined from '@mui/icons-material/ChatBubbleOutlineOutlined';
import DataObjectOutlined from '@mui/icons-material/DataObjectOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import PersonOutlined from '@mui/icons-material/PersonOutlined';
import TerminalOutlined from '@mui/icons-material/TerminalOutlined';

export const EDITOR_SECTIONS = [
    { value: 0, slug: 'character', label: 'Character', icon: PersonOutlined, hint: 'Name, description and first message' },
    { value: 1, slug: 'greetings', label: 'Greetings', icon: ChatBubbleOutlineOutlined, hint: 'Alternate greetings' },
    { value: 2, slug: 'creator', label: 'Creator', icon: BadgeOutlined, hint: 'Creator metadata and notes' },
    { value: 3, slug: 'prompts', label: 'Prompts', icon: TerminalOutlined, hint: 'System prompt and post-history instructions' },
    { value: 4, slug: 'lorebook', label: 'Lorebook', icon: MenuBookOutlined, hint: 'World info and lorebook entries' },
    { value: 5, slug: 'assets', label: 'Assets', icon: ImageOutlined, hint: 'Images, audio and video stored in the card' },
    { value: 6, slug: 'groups', label: 'Groups', icon: GroupsOutlined, hint: 'Group-only greetings' },
    { value: 7, slug: 'tools', label: 'Tools', icon: AutoFixHighOutlined, hint: 'Macros and bulk actions' },
    { value: 8, slug: 'advanced', label: 'Advanced', icon: DataObjectOutlined, hint: 'Raw JSON and low-level fields' },
];
