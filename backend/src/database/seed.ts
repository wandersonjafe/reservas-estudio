import "reflect-metadata";
import { AppDataSource } from "../config/data-source";
import { PhotoPackage } from "../entities/PhotoPackage";

const INITIAL_PACKAGES = [
    {
        slug: "retrato-essencial",
        name: "Retrato Essencial",
        description:
            "Sessão individual voltada a retratos profissionais ou perfil artístico em estúdio ou locação externa.",
            durationMins: 60,
            photosCount: 15,
            priceInCents: 25000,
    },
    {
        slug: "ensaio-externo-completo",
        name: "Ensaio Externo Completo",
        description:
            "Ensaio fotográfico com troca de figurino, direção fotográfica  e entrega de fotos em alta resolução.",
            durationMins: 120,
            photosCount: 35,
            priceInCents: 45000,
    },
    {
        slug: "editorial-estudio",
        name: "Editorial & Estúdio",
        description:
            "Produção completa em estúdio com iluminação controlada, cenografia básica e curadoria estendida.",
            durationMins: 180,
            photosCount: 50,
            priceInCents: 68000,
    },
];

export async function seedPackages(): Promise<void> {
    const repo = AppDataSource.getRepository(PhotoPackage);

    for (const item of INITIAL_PACKAGES) {
        const existing = await repo.findOne({ where: { slug: item.slug } });
        if (!existing) {
            const entity = repo.create(item);
            await repo.save(entity);
        }
    }
}

if (require.main === module) {
    AppDataSource.initialize()
    .then(async () => {
        await seedPackages();
        console.log("Seed de pacotes concluído.");
        await AppDataSource.destroy();
    })
    .catch(async (err) => {
        console.error("Erro ao executar seed:", err);
        if (AppDataSource.isInitialized) {
            await AppDataSource.destroy();
        }
        process.exit(1);
    });
}