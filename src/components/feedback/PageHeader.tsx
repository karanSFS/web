import { PageArt, type PageScene } from '@/components/art/PageArt';

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  scene?: PageScene;
};

export function PageHeader({ title, description, actions, scene }: PageHeaderProps) {
  return (
    <div className="mb-6">
      {scene ? (
        <div className="mb-4 h-[112px] overflow-hidden rounded-[16px] sm:h-[132px]">
          <PageArt scene={scene} />
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="m-0 text-[30px] font-extrabold tracking-[-0.035em] text-[#0F1222] md:text-[34px]">
            {title}
          </h1>
          {description ? (
            <p className="mb-0 mt-2 max-w-2xl text-[15px] leading-relaxed text-[#6B7280]">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
