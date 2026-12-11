'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Sketch extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      Sketch.hasMany(models.Comment, { foreignKey: 'sketchId', as: 'comments' });
    }
  }
  Sketch.init({
    title: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: { len: [3, 50] }
    },
    content: {
      type: DataTypes.STRING(500),
      allowNull: false,
      validate: { len: [5, 500] }
    },
    author: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: { len: [2, 30] }
    },
    paperType: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: { len: [1, 30] }
    },
    imageUrl: DataTypes.STRING(2048),
    readingTime: DataTypes.INTEGER,
    warmth: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1
    }
  }, {
    sequelize,
    modelName: 'Sketch',
  });
  return Sketch;
};