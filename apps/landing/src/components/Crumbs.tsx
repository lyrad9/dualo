import { Fragment } from "react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";

/** Fil d'Ariane : le dernier nom est la page ouverte. */
export function Crumbs({ list, label }: { list: [name: string, path: string][]; label: string }) {
  return (
    <Breadcrumb aria-label={label}>
      <BreadcrumbList>
        {list.map(([name, path], i) =>
          i === list.length - 1 ? (
            <BreadcrumbItem key={path}><BreadcrumbPage className="font-medium">{name}</BreadcrumbPage></BreadcrumbItem>
          ) : (
            <Fragment key={path}>
              <BreadcrumbItem><BreadcrumbLink href={path}>{name}</BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator />
            </Fragment>
          ),
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
