import { Check, Column, Entity, Index, JoinColumn, ManyToOne, type Relation } from 'typeorm';
import { TenantEntity } from '../../database/tenant.entity.js';
import { StoredFile } from '../files/stored-file.entity.js';
import { Project } from './project.entity.js';

/** Print file of a project. Stored in the product's Projetos folder (see file-folders). */
@Entity('project_files')
@Index(['projectId'])
@Check('chk_project_file_format', `"format" IN ('stl','3mf','obj','gcode','step','stp')`)
@Check('chk_project_file_source', `"file_id" IS NOT NULL OR "external_url" IS NOT NULL`)
export class ProjectFile extends TenantEntity {
  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project: Relation<Project>;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 10 })
  format: string;

  @Column({ type: 'uuid', nullable: true })
  fileId: string | null;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'file_id' })
  file: Relation<StoredFile> | null;

  @Column({ type: 'varchar', length: 2000, nullable: true })
  externalUrl: string | null;
}
