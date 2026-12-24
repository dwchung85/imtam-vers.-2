import { createFileRoute } from "@tanstack/react-router";
import ImtamApp from "../imtam/App";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "임탐 - 집 구경 플랫폼" },
      { name: "description", content: "실제 사는 사람의 집을 직접 구경하는 플랫폼, 임탐입니다." },
      { property: "og:title", content: "임탐 - 집 구경 플랫폼" },
      { property: "og:description", content: "실제 사는 사람의 집을 직접 구경하는 플랫폼, 임탐입니다." },
       { property: "og:type", content: "website" },
       { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return <ImtamApp />;
}
