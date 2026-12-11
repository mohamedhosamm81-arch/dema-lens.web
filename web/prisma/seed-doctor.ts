import { hash } from "@node-rs/argon2";
import { PrismaClient, Role } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await hash("Doctor@2026", {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { email: "dr.karim" },
    update: {
      passwordHash,
      isActive: true,
      mustChangePassword: false,
      role: Role.DOCTOR,
    },
    create: {
      email: "dr.karim",
      name: "Dr. Karim Mansour",
      specialty: "Dermatology",
      role: Role.DOCTOR,
      passwordHash,
      isActive: true,
      mustChangePassword: false,
    },
  });
  console.log("SEEDED_DOCTOR_OK");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
