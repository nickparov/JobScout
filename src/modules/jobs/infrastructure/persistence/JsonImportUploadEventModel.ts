import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class JsonImportUploadEventModel extends Model<
  InferAttributes<JsonImportUploadEventModel>,
  InferCreationAttributes<JsonImportUploadEventModel>
> {
  declare id: string;
  declare upload_id: string;
  declare seq: number;
  declare created_at: string;
  declare level: string;
  declare step: string;
  declare event_type: string;
  declare message: string;
  declare payload_json: string | null;
}

export function initJsonImportUploadEventModel(
  sequelize: Sequelize
): typeof JsonImportUploadEventModel {
  JsonImportUploadEventModel.init(
    {
      id: { type: DataTypes.TEXT, primaryKey: true },
      upload_id: { type: DataTypes.TEXT, allowNull: false },
      seq: { type: DataTypes.INTEGER, allowNull: false },
      created_at: { type: DataTypes.TEXT, allowNull: false },
      level: { type: DataTypes.TEXT, allowNull: false },
      step: { type: DataTypes.TEXT, allowNull: false },
      event_type: { type: DataTypes.TEXT, allowNull: false },
      message: { type: DataTypes.TEXT, allowNull: false },
      payload_json: { type: DataTypes.TEXT, allowNull: true },
    },
    {
      sequelize,
      tableName: 'json_import_upload_events',
      timestamps: false,
      freezeTableName: true,
      indexes: [{ fields: ['upload_id', 'seq'] }],
    }
  );
  return JsonImportUploadEventModel;
}
