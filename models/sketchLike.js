'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class SketchLike extends Model {
    static associate(models) {
      SketchLike.belongsTo(models.Sketch, { foreignKey: 'sketchId', as: 'sketch' });
      SketchLike.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
    }
  }

  SketchLike.init({
    sketchId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'SketchLike',
    indexes: [{
      unique: true,
      fields: ['sketchId', 'userId']
    }]
  });

  return SketchLike;
};
