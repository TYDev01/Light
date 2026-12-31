import { Voltage } from "@/components/sections/Voltage";
import { PageTitle } from "@/components/ui/cards";

export const metadata = { title: "Voltage" };

export default function Page() {
  return (
    <>
      <PageTitle>Voltage</PageTitle>
      <Voltage />
    </>
  );
}
