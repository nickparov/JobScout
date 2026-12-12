import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class JsonImportUploadModel extends Model<
  InferAttributes<JsonImportUploadModel>,
  InferCreationAttributes<JsonImportUploadModel>
> {
  declare id: string;
  declare label: string;
  declare status: string;
  declare started_at: string;
  declare finished_at: string | null;
  declare error: string | null;
  declare read: number;
  declare invalid: number;
  declare repaired: number;
  declare duplicates: number;
  declare unique_count: number;
  declare inserted: number;
  declare rediscovered: number;
  declare repair_batch_size: number;
  declare repair_concurrency: number;
  declare updated_at: string;
}

export function initJsonImportUploadModel(
  sequelize: Sequelize
): typeof JsonImportUploadModel {
  JsonImportUploadModel.init(
    {
      id: { type: DataTypes.TEXT, primaryKey: true },
      label: { type: DataTypes.TEXT, allowNull: false },
      status: { type: DataTypes.TEXT, allowNull: false },
      started_at: { type: DataTypes.TEXT, allowNull: false },
      finished_at: { type: DataTypes.TEXT, allowNull: true },
      error: { type: DataTypes.TEXT, allowNull: true },
      read: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      invalid: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      repaired: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      duplicates: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      unique_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      inserted: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      rediscovered: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      repair_batch_size: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 5 },
      repair_concurrency: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 4,
      },
      updated_at: { type: DataTypes.TEXT, allowNull: false },
    },
    {
      sequelize,
      tableName: 'json_import_uploads',
      timestamps: false,
      freezeTableName: true,
    }
  );
  return JsonImportUploadModel;
}
