import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class DiscoverRunJobModel extends Model<
  InferAttributes<DiscoverRunJobModel>,
  InferCreationAttributes<DiscoverRunJobModel>
> {
  declare run_id: string;
  declare job_id: string;
  declare inserted_at: string;
}

export function initDiscoverRunJobModel(
  sequelize: Sequelize
): typeof DiscoverRunJobModel {
  DiscoverRunJobModel.init(
    {
      run_id: { type: DataTypes.TEXT, primaryKey: true },
      job_id: { type: DataTypes.TEXT, primaryKey: true },
      inserted_at: { type: DataTypes.TEXT, allowNull: false },
    },
    {
      sequelize,
      tableName: 'discover_run_jobs',
      timestamps: false,
      freezeTableName: true,
    }
  );
  return DiscoverRunJobModel;
}
