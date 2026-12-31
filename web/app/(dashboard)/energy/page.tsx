import { Energy } from "@/components/sections/Energy";
import { PageTitle } from "@/components/ui/cards";

export const metadata = { title: "Energy" };

export default function Page() {
  return (
    <>
      <PageTitle>Energy</PageTitle>
      <Energy />
    </>
  );
}
