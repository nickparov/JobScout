import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class JobModel extends Model<
  InferAttributes<JobModel>,
  InferCreationAttributes<JobModel>
> {
  declare id: string;
  declare source: string;
  declare external_id: string | null;
  declare employer_requisition_id: string | null;
  declare title: string;
  declare company: string;
  declare location: string | null;
  declare workplace_type: string | null;
  declare employment_type: string | null;
  declare salary_min: number | null;
  declare salary_max: number | null;
  declare salary_currency: string | null;
  declare sponsorship_status: string | null;
  declare source_url: string | null;
  declare application_url: string | null;
  declare application_destination: string | null;
  declare posted_at: string | null;
  declare status: string;
  declare discovered_at: string;
  declare updated_at: string;
}

export function initJobModel(sequelize: Sequelize): typeof JobModel {
  JobModel.init(
    {
      id: { type: DataTypes.TEXT, primaryKey: true },
      source: { type: DataTypes.TEXT, allowNull: false },
      external_id: { type: DataTypes.TEXT, allowNull: true },
      employer_requisition_id: { type: DataTypes.TEXT, allowNull: true },
      title: { type: DataTypes.TEXT, allowNull: false },
      company: { type: DataTypes.TEXT, allowNull: false },
      location: { type: DataTypes.TEXT, allowNull: true },
      workplace_type: { type: DataTypes.TEXT, allowNull: true },
      employment_type: { type: DataTypes.TEXT, allowNull: true },
      salary_min: { type: DataTypes.REAL, allowNull: true },
      salary_max: { type: DataTypes.REAL, allowNull: true },
      salary_currency: { type: DataTypes.TEXT, allowNull: true },
      sponsorship_status: { type: DataTypes.TEXT, allowNull: true },
      source_url: { type: DataTypes.TEXT, allowNull: true },
      application_url: { type: DataTypes.TEXT, allowNull: true },
      application_destination: { type: DataTypes.TEXT, allowNull: true },
      posted_at: { type: DataTypes.TEXT, allowNull: true },
      status: { type: DataTypes.TEXT, allowNull: false },
      discovered_at: { type: DataTypes.TEXT, allowNull: false },
      updated_at: { type: DataTypes.TEXT, allowNull: false },
    },
    {
      sequelize,
      tableName: 'jobs',
      timestamps: false,
      underscored: false,
      freezeTableName: true,
    }
  );
  return JobModel;
}
