import { Type, FunctionDeclaration } from '@google/genai';
import { z } from 'zod';

const MOCK_WALLETS: Record<string, { owner: string; currency: string; balance: number; isActive: boolean }> = {
  'wallet-001': { owner: 'Gonzalo Sandoval', currency: 'ARS', balance: 125000.5, isActive: true },
  'wallet-002': { owner: 'Ana Pérez', currency: 'ARS', balance: 48200.0, isActive: true },
  'wallet-003': { owner: 'Cuenta Suspendida', currency: 'USD', balance: 0, isActive: false },
};

const getWalletBalanceInputSchema = z.object({
  walletId: z.string().min(1),
});

const calculateTransferFeeInputSchema = z.object({
  amount: z.number().positive(),
  isInstant: z.boolean().default(true),
});

export const agentToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'getWalletBalance',
    description: 'Consulta el saldo actual, moneda y estado activo de una billetera por su ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        walletId: {
          type: Type.STRING,
          description: 'Identificador único de la billetera, por ejemplo wallet-001.',
        },
      },
      required: ['walletId'],
    },
  },
  {
    name: 'calculateTransferFee',
    description: 'Calcula la comisión y el monto neto de una transferencia según el monto y si es inmediata.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        amount: {
          type: Type.NUMBER,
          description: 'Monto bruto a transferir en pesos o dólares.',
        },
        isInstant: {
          type: Type.BOOLEAN,
          description: 'Indica si la acreditación es inmediata (true) o diferida 24h (false).',
        },
      },
      required: ['amount'],
    },
  },
];

export async function executeAgentTool(name: string, rawArgs: unknown): Promise<Record<string, unknown>> {
  switch (name) {
    case 'getWalletBalance': {
      const { walletId } = getWalletBalanceInputSchema.parse(rawArgs);
      const wallet = MOCK_WALLETS[walletId];
      if (!wallet) {
        return { found: false, error: `No existe la billetera ${walletId}` };
      }
      return { found: true, walletId, ...wallet };
    }

    case 'calculateTransferFee': {
      const { amount, isInstant } = calculateTransferFeeInputSchema.parse(rawArgs);
      const rate = isInstant ? 0.015 : 0.005;
      const fee = Number((amount * rate).toFixed(2));
      const netAmount = Number((amount - fee).toFixed(2));
      return { amount, isInstant, ratePercentage: rate * 100, fee, netAmount };
    }

    default:
      return { error: `Herramienta desconocida: ${name}` };
  }
}