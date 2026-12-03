import type { PowerId } from '@shared/types/user.types';

export interface Power {
  id: PowerId;
  name: string;
  description: string;
  image: string;
}