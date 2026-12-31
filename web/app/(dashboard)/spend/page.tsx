import { Spend } from "@/components/sections/Spend";
import { PageTitle } from "@/components/ui/cards";

export const metadata = { title: "Spend" };

export default function Page() {
  return (
    <>
      <PageTitle>Spend</PageTitle>
      <Spend />
    </>
  );
}
