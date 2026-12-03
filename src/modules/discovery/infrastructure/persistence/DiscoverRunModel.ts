import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class DiscoverRunModel extends Model<
  InferAttributes<DiscoverRunModel>,
  InferCreationAttributes<DiscoverRunModel>
> {
  declare id: string;
  declare type: string;
  declare status: string;
  declare started_at: string;
  declare finished_at: string | null;
  declare dry_run: number;
  declare result_status: string | null;
  declare error: string | null;
  declare config_json: string | null;
  declare counters_json: string | null;
  declare log_text: string;
  declare updated_at: string;
}

export function initDiscoverRunModel(
  sequelize: Sequelize
): typeof DiscoverRunModel {
  DiscoverRunModel.init(
    {
      id: { type: DataTypes.TEXT, primaryKey: true },
      type: { type: DataTypes.TEXT, allowNull: false },
      status: { type: DataTypes.TEXT, allowNull: false },
      started_at: { type: DataTypes.TEXT, allowNull: false },
      finished_at: { type: DataTypes.TEXT, allowNull: true },
      dry_run: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      result_status: { type: DataTypes.TEXT, allowNull: true },
      error: { type: DataTypes.TEXT, allowNull: true },
      config_json: { type: DataTypes.TEXT, allowNull: true },
      counters_json: { type: DataTypes.TEXT, allowNull: true },
      log_text: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
      updated_at: { type: DataTypes.TEXT, allowNull: false },
    },
    {
      sequelize,
      tableName: 'discover_runs',
      timestamps: false,
      freezeTableName: true,
    }
  );
  return DiscoverRunModel;
}
