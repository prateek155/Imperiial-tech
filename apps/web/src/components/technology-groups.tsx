import { technologyGroups } from "@/data/corporate-site";

export function TechnologyGroups() {
  return (
    <div className="technology-grid">
      {technologyGroups.map((group) => {
        const Icon = group.icon;

        return (
          <article className="technology-card" key={group.label}>
            <span className="icon-frame"><Icon aria-hidden="true" size={20} strokeWidth={1.7} /></span>
            <div>
              <h3>{group.label}</h3>
              <p>{group.description}</p>
              <ul className="tag-list" aria-label={`${group.label} technologies`}>
                {group.technologies.map((technology) => <li key={technology}>{technology}</li>)}
              </ul>
            </div>
          </article>
        );
      })}
    </div>
  );
}
