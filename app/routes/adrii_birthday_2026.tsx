import type { Route } from "./+types/home";
import { AdriiBirthday2026 } from "../pages/adrii_birthday_2026/adrii_birthday_2026";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Adrii's Birthday 2026" },
    { name: "description", content: "Celebrating Adrii's birthday!" },
  ];
}

export function loader({ context }: Route.LoaderArgs) {
  return { message: context.VALUE_FROM_EXPRESS };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return <AdriiBirthday2026 />;
}
