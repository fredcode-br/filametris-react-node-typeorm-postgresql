import {
  Column,
  CreateDateColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  type ColumnOptions,
} from 'typeorm';

export abstract class BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

/** numeric(14,2): money typed by the user. Values travel as strings. */
export const MoneyColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 14, scale: 2, ...options });

/** numeric(18,6): unit costs and hourly rates (R$/g has many decimals). */
export const RateColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 18, scale: 6, ...options });

/** numeric(7,4): percentage as typed (14.5 = 14.5%). */
export const PercentColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 7, scale: 4, ...options });

/** numeric(14,4): quantities. */
export const QuantityColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 14, scale: 4, ...options });
