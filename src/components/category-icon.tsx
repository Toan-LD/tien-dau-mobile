import { Ionicons } from "@expo/vector-icons";

import { Colors } from "@/constants/theme";
import { ioniconFor } from "@/lib/category-icons";

type Props = { iconKey: string | null | undefined; size?: number };

export function CategoryIcon({ iconKey, size = 22 }: Readonly<Props>) {
    return (
        <Ionicons name={ioniconFor(iconKey)} size={size} color={Colors.icon} />
    );
}
