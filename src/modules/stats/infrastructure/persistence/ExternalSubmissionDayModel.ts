import {
  DataTypes,
  Model,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class ExternalSubmissionDayModel extends Model<
  InferAttributes<ExternalSubmissionDayModel>,
  InferCreationAttributes<ExternalSubmissionDayModel>
> {
  declare day: string;
  declare count: number;
}

export function initExternalSubmissionDayModel(
  sequelize: Sequelize
): typeof ExternalSubmissionDayModel {
  ExternalSubmissionDayModel.init(
    {
      day: { type: DataTypes.TEXT, primaryKey: true },
      count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    {
      sequelize,
      tableName: 'external_submission_days',
      timestamps: false,
      freezeTableName: true,
    }
  );
  return ExternalSubmissionDayModel;
}
