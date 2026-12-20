import OrganizationsDirectory from "@/components/organizations/OrganizationsDirectory";
import TopHeader from "@/components/organizations/TopHeader";
import { listFiltersOf } from "@/lib/organizationPlans";

export const metadata = { title: "Organizations" };

type OrganizationsPageProps = {
  searchParams?: Promise<{
    search?: string;
    page?: string;
    plan?: string;
    billing?: string;
    usage?: string;
  }>;
};

export default async function OrganizationsPage({ searchParams }: OrganizationsPageProps) {
  const params = await searchParams;
  const search = params?.search || "";
  const pageParam = Number.parseInt(params?.page || "1", 10);
  const currentPage = Number.isNaN(pageParam) || pageParam < 1 ? 1 : pageParam;

  return (
    <div className="mx-auto w-full max-w-[1540px] space-y-6 lg:grid lg:h-[calc(100dvh-48px)] lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-6 lg:space-y-0">
      <TopHeader />
      <OrganizationsDirectory search={search} page={currentPage} filters={listFiltersOf(params ?? {})} />
    </div>
  );
}
