import { Trends } from "@/components/sections/Trends";
import { Hours } from "@/components/sections/Hours";
import { PageTitle } from "@/components/ui/cards";

export const metadata = { title: "Trends" };

export default function Page() {
  return (
    <>
      <PageTitle>Trends</PageTitle>
      <Trends />
      <Hours />
    </>
  );
}
